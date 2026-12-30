import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'

const home = mkdtempSync(join(tmpdir(), 'token-studio-test-'))
process.env.DSH_HOME = home
const host = await import('../src/host.js')

after(() => rmSync(home, { recursive: true, force: true }))

test('normalizeSettings: defaults, clamps and URL validation', () => {
  const defaults = host.DEFAULT_SETTINGS
  assert.equal(host.normalizeSettings({}).refreshSeconds, defaults.refreshSeconds)
  assert.equal(host.normalizeSettings({ refreshSeconds: 1 }).refreshSeconds, defaults.refreshSeconds)
  assert.equal(host.normalizeSettings({ refreshSeconds: 3600 }).refreshSeconds, 3600)
  assert.equal(host.normalizeSettings({ refreshSeconds: 60.5 }).refreshSeconds, defaults.refreshSeconds)
  assert.equal(host.normalizeSettings({ apiKeyRef: 'not a ref' }).apiKeyRef, defaults.apiKeyRef)
  assert.equal(host.normalizeSettings({ apiKeyRef: 'DEEPSEEK_API_KEY_2' }).apiKeyRef, 'DEEPSEEK_API_KEY_2')
  assert.equal(host.normalizeSettings({ currency: 'EUR' }).currency, defaults.currency)
  assert.equal(host.normalizeSettings({ theme: 'neon' }).theme, defaults.theme)
  assert.equal(host.normalizeSettings({ accentColor: 'red' }).accentColor, defaults.accentColor)
  assert.equal(host.normalizeSettings({}).showHistory, true)
  assert.equal(host.normalizeSettings({ showHistory: false }).showHistory, false)
  assert.equal(host.normalizeBaseUrl('https://api.deepseek.com/'), 'https://api.deepseek.com')
  assert.equal(host.normalizeBaseUrl('http://127.0.0.1:8787/v1/'), 'http://127.0.0.1:8787/v1')
  assert.equal(host.normalizeBaseUrl('javascript:alert(1)'), defaults.apiBaseUrl)
  assert.equal(host.normalizeBaseUrl('https://user:pass@example.com'), defaults.apiBaseUrl)
})

test('parseDeepSeekBalance: official payload and multiple wallets', () => {
  const parsed = host.parseDeepSeekBalance({
    is_available: true,
    balance_infos: [
      { currency: 'CNY', total_balance: '4.88', granted_balance: '0.00', topped_up_balance: '4.88' },
      { currency: 'USD', total_balance: '1.2500', granted_balance: '0.2500', topped_up_balance: '1.0000' },
    ],
  })
  assert.equal(parsed.isAvailable, true)
  assert.equal(parsed.wallets.length, 2)
  assert.deepEqual(parsed.wallets[0], {
    currency: 'CNY', totalBalance: '4.88', grantedBalance: '0.00', toppedUpBalance: '4.88',
  })
  assert.equal(parsed.wallets[1].currency, 'USD')
  assert.throws(() => host.parseDeepSeekBalance({}), /balance_infos/)
  assert.equal(host.parseDeepSeekBalance({ balance_infos: [{ currency: 'CNY', total_balance: '1' }] }).wallets[0].grantedBalance, '0.00')
})

test('fetchDeepSeekBalance: URL, auth header and classified errors', async () => {
  const calls = []
  const fetchOk = async (url, init) => {
    calls.push({ url, init })
    return new Response(JSON.stringify({
      is_available: true,
      balance_infos: [{ currency: 'CNY', total_balance: '4.88', granted_balance: '0.00', topped_up_balance: '4.88' }],
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const ok = await host.fetchDeepSeekBalance({ apiKey: 'sk-test', baseUrl: 'https://api.deepseek.com/', fetchImpl: fetchOk })
  assert.equal(ok.ok, true)
  assert.equal(ok.wallets[0].totalBalance, '4.88')
  assert.equal(calls[0].url, 'https://api.deepseek.com/user/balance')
  assert.equal(calls[0].init.headers.authorization, 'Bearer sk-test')

  const unauthorized = await host.fetchDeepSeekBalance({
    apiKey: 'sk-test',
    fetchImpl: async () => new Response('{"error":"bad"}', { status: 401 }),
  })
  assert.equal(unauthorized.ok, false)
  assert.equal(unauthorized.code, 'auth')

  const parseError = await host.fetchDeepSeekBalance({
    apiKey: 'sk-test',
    fetchImpl: async () => new Response('not json', { status: 200 }),
  })
  assert.equal(parseError.code, 'parse')

  const timeout = await host.fetchDeepSeekBalance({
    apiKey: 'sk-test',
    fetchImpl: async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }) },
  })
  assert.equal(timeout.code, 'timeout')
})

function makeFakeContext() {
  const credentialsState = {
    values: new Map([['DEEPSEEK_API_KEY', 'sk-status-key']]),
    describeCalls: 0,
    setCalls: 0,
    unsetCalls: 0,
  }
  const credentials = {
    async resolve(ref) {
      const value = credentialsState.values.get(ref)
      return value ? { value, source: 'file' } : undefined
    },
    async describe(ref) {
      credentialsState.describeCalls++
      const configured = credentialsState.values.has(ref)
      return { configured, source: configured ? 'file' : undefined, writable: true }
    },
    async set(ref, value) {
      credentialsState.setCalls++
      credentialsState.values.set(ref, value)
    },
    async unset(ref) {
      credentialsState.unsetCalls++
      credentialsState.values.delete(ref)
    },
  }
  let definition
  const ctx = {
    credentials,
    get(name) {
      if (name === 'credentials') return credentials
      return undefined
    },
    webServer: {
      register(route) {
        definition = route
        return () => {}
      },
    },
  }
  return { ctx, getDefinition: () => definition, getHandler: () => definition.handler, credentialsState }
}

async function callRoute(handler, method, url, body) {
  const request = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))])
  request.method = method
  request.url = url
  request.headers = {}
  return new Promise((resolve, reject) => {
    let status = 200
    const response = {
      writeHead(code) { status = code; return this },
      end(chunk) {
        try { resolve({ status, body: JSON.parse(String(chunk)) }) } catch (error) { reject(error) }
      },
    }
    Promise.resolve(handler(request, response)).catch(reject)
  })
}

test('routes: settings round-trip, authenticated read, key never returned', async () => {
  const { ctx, getHandler } = makeFakeContext()
  const register = host.registerRoutes(ctx)
  assert.equal(typeof register, 'function')
  const handler = getHandler()

  const settings = await callRoute(handler, 'GET', '/token-studio/api/settings')
  assert.equal(settings.status, 200)
  assert.equal(settings.body.ok, true)
  assert.equal(settings.body.keyInfo.configured, true)
  assert.equal('value' in settings.body.keyInfo, false)
  assert.equal(JSON.stringify(settings.body).includes('sk-status-key'), false)

  const updated = await callRoute(handler, 'POST', '/token-studio/api/settings', { refreshSeconds: 120, theme: 'dark', headerContent: 'tokens' })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.settings.refreshSeconds, 120)
  assert.equal(updated.body.settings.theme, 'dark')
  assert.equal(updated.body.settings.headerContent, 'tokens')

  const unknown = await callRoute(handler, 'POST', '/token-studio/api/settings', { magic: true })
  assert.equal(unknown.status, 400)
  assert.equal(unknown.body.code, 'unknown-setting')

  const keyWrite = await callRoute(handler, 'POST', '/token-studio/api/key', { action: 'set', value: 'sk-new-secret' })
  assert.equal(keyWrite.status, 200)
  assert.equal(JSON.stringify(keyWrite.body).includes('sk-new-secret'), false)
  assert.equal(keyWrite.body.keyInfo.configured, true)

  const keyClear = await callRoute(handler, 'POST', '/token-studio/api/key', { action: 'unset' })
  assert.equal(keyClear.body.keyInfo.configured, false)
})

test('routes: balance uses host credentials and hides the key', async () => {
  const { ctx, getHandler, credentialsState } = makeFakeContext()
  host.registerRoutes(ctx)
  const handler = getHandler()
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'https://api.deepseek.com/user/balance')
    assert.equal(init.headers.authorization, `Bearer ${credentialsState.values.get('DEEPSEEK_API_KEY')}`)
    return new Response(JSON.stringify({
      is_available: true,
      balance_infos: [{ currency: 'CNY', total_balance: '4.88', granted_balance: '0.00', topped_up_balance: '4.88' }],
    }), { status: 200 })
  }
  try {
    const response = await callRoute(handler, 'GET', '/token-studio/api/balance?force=1')
    assert.equal(response.status, 200)
    assert.equal(response.body.ok, true)
    assert.equal(response.body.balance.wallets[0].totalBalance, '4.88')
    assert.equal(response.body.balance.source, '凭据库')
    assert.equal(JSON.stringify(response.body).includes('sk-status-key'), false)
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('routes: rely on DSH WebServer required authentication', async () => {
  const { ctx, getDefinition } = makeFakeContext()
  host.registerRoutes(ctx)
  const definition = getDefinition()
  assert.equal(definition.kind, 'prefix')
  assert.equal(definition.path, '/token-studio')
  assert.equal(definition.auth, 'required')
  assert.equal(host.inject.includes('connection'), false)
})
