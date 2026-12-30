// Token Studio · Host 半边。
// 读取 DSH 凭据库中的 DeepSeek API Key，代浏览器请求官方余额端点；
// 浏览器只知道余额数字，永远拿不到 API Key。设置保存在 $DSH_HOME/token-studio/settings.json。
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const name = 'token-studio'
export const inject = ['webServer']

const BASE = '/token-studio'
const VERSION = '0.2.0'
const BALANCE_CACHE_MS = 10_000
const MAX_BODY_BYTES = 64 * 1024
const DEFAULTS = JSON.parse(readFileSync(new URL('../shared/default-settings.json', import.meta.url), 'utf8'))
export const DEFAULT_SETTINGS = Object.freeze(DEFAULTS)

export const SETTINGS_FILE = join(
  process.env.DSH_HOME || join(homedir(), '.dsh'),
  'token-studio',
  'settings.json',
)

const ENUMS = {
  currency: ['auto', 'CNY', 'USD'],
  headerContent: ['both', 'balance', 'tokens'],
  tokenBreakdown: ['all', 'io', 'simple'],
  theme: ['auto', 'light', 'dark'],
  language: ['zh', 'en'],
  density: ['comfortable', 'compact'],
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const bool = (value, fallback) => (typeof value === 'boolean' ? value : fallback)
const integer = (value, fallback, min, max) => {
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(number) || number < min || number > max) return fallback
  return number
}
const numberOr = (value, fallback) => {
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) && number >= 0 && number <= 1e9 ? number : fallback
}
const enumValue = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback)

export function normalizeBaseUrl(value, fallback = DEFAULT_SETTINGS.apiBaseUrl) {
  try {
    const url = new URL(String(value).trim())
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return fallback
    if (url.username || url.password || url.search || url.hash) return fallback
    const path = url.pathname.replace(/\/+$/, '')
    return `${url.origin}${path === '/' ? '' : path}`
  } catch {
    return fallback
  }
}

/** Normalize a settings object; unknown keys are ignored and invalid values fall back. */
export function normalizeSettings(input, base = DEFAULT_SETTINGS) {
  const value = isObject(input) ? input : {}
  const fallback = base || DEFAULT_SETTINGS
  const apiKeyRef = typeof value.apiKeyRef === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(value.apiKeyRef)
    ? value.apiKeyRef
    : fallback.apiKeyRef
  return {
    apiKeyRef,
    apiBaseUrl: normalizeBaseUrl(value.apiBaseUrl, fallback.apiBaseUrl),
    refreshSeconds: integer(value.refreshSeconds, fallback.refreshSeconds, 15, 3600),
    requestTimeoutMs: integer(value.requestTimeoutMs, fallback.requestTimeoutMs, 1000, 60000),
    currency: enumValue(value.currency, ENUMS.currency, fallback.currency),
    showHeader: bool(value.showHeader, fallback.showHeader),
    headerContent: enumValue(value.headerContent, ENUMS.headerContent, fallback.headerContent),
    headerCompact: bool(value.headerCompact, fallback.headerCompact),
    showBalance: bool(value.showBalance, fallback.showBalance),
    showTokens: bool(value.showTokens, fallback.showTokens),
    showHistory: bool(value.showHistory, fallback.showHistory),
    showGranted: bool(value.showGranted, fallback.showGranted),
    showToppedUp: bool(value.showToppedUp, fallback.showToppedUp),
    showCacheHit: bool(value.showCacheHit, fallback.showCacheHit),
    showContext: bool(value.showContext, fallback.showContext),
    showSessionTitle: bool(value.showSessionTitle, fallback.showSessionTitle),
    showUpdatedAt: bool(value.showUpdatedAt, fallback.showUpdatedAt),
    tokenBreakdown: enumValue(value.tokenBreakdown, ENUMS.tokenBreakdown, fallback.tokenBreakdown),
    maskBalance: bool(value.maskBalance, fallback.maskBalance),
    lowBalanceThreshold: numberOr(value.lowBalanceThreshold, fallback.lowBalanceThreshold),
    criticalBalanceThreshold: numberOr(value.criticalBalanceThreshold, fallback.criticalBalanceThreshold),
    accentColor: typeof value.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.accentColor)
      ? value.accentColor
      : fallback.accentColor,
    theme: enumValue(value.theme, ENUMS.theme, fallback.theme),
    language: enumValue(value.language, ENUMS.language, fallback.language),
    density: enumValue(value.density, ENUMS.density, fallback.density),
    customTitle: typeof value.customTitle === 'string' ? value.customTitle.trim().slice(0, 48) : fallback.customTitle,
    autoRefresh: bool(value.autoRefresh, fallback.autoRefresh),
    pauseWhenHidden: bool(value.pauseWhenHidden, fallback.pauseWhenHidden),
    notifyEnabled: bool(value.notifyEnabled, fallback.notifyEnabled),
    notifyLowBalance: bool(value.notifyLowBalance, fallback.notifyLowBalance),
    notifyCriticalBalance: bool(value.notifyCriticalBalance, fallback.notifyCriticalBalance),
    notificationCooldownMinutes: integer(
      value.notificationCooldownMinutes,
      fallback.notificationCooldownMinutes,
      5,
      10080,
    ),
  }
}

export function loadSettings() {
  try {
    if (!existsSync(SETTINGS_FILE)) return normalizeSettings(DEFAULT_SETTINGS)
    return normalizeSettings(JSON.parse(readFileSync(SETTINGS_FILE, 'utf8')))
  } catch {
    return normalizeSettings(DEFAULT_SETTINGS)
  }
}

export function saveSettings(input, base = DEFAULT_SETTINGS) {
  const settings = normalizeSettings(input, base)
  const directory = dirname(SETTINGS_FILE)
  mkdirSync(directory, { recursive: true })
  const temporary = `${SETTINGS_FILE}.tmp`
  writeFileSync(temporary, `${JSON.stringify(settings, null, 2)}\n`, 'utf8')
  renameSync(temporary, SETTINGS_FILE)
  return settings
}

export function buildBalanceUrl(baseUrl) {
  return `${normalizeBaseUrl(baseUrl)}/user/balance`
}

export function parseDeepSeekBalance(payload) {
  if (!isObject(payload) || !Array.isArray(payload.balance_infos)) {
    throw new Error('余额接口返回格式异常：缺少 balance_infos。')
  }
  const decimal = (value) => {
    if (typeof value === 'string' && /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return value
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
    return null
  }
  const wallets = []
  for (const item of payload.balance_infos) {
    if (!isObject(item) || typeof item.currency !== 'string') continue
    const totalBalance = decimal(item.total_balance)
    if (totalBalance === null) continue
    wallets.push({
      currency: item.currency.toUpperCase(),
      totalBalance,
      grantedBalance: decimal(item.granted_balance) ?? '0.00',
      toppedUpBalance: decimal(item.topped_up_balance) ?? '0.00',
    })
  }
  return { isAvailable: payload.is_available !== false, wallets }
}

function classifyHttpError(status) {
  if (status === 401 || status === 403) return { code: 'auth', message: `DeepSeek API Key 无效或无权限（HTTP ${status}）。` }
  if (status === 429) return { code: 'rate-limit', message: '余额查询过于频繁，请稍后再试（HTTP 429）。' }
  if (status >= 500) return { code: 'upstream', message: `DeepSeek 余额服务暂时不可用（HTTP ${status}）。` }
  return { code: 'http', message: `余额接口请求失败（HTTP ${status}）。` }
}

export async function fetchDeepSeekBalance({ apiKey, baseUrl = DEFAULT_SETTINGS.apiBaseUrl, timeoutMs = 12000, fetchImpl = fetch }) {
  let response
  try {
    response = await fetchImpl(buildBalanceUrl(baseUrl), {
      method: 'GET',
      headers: { authorization: `Bearer ${apiKey}`, accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      return { ok: false, code: 'timeout', message: 'DeepSeek 余额查询超时。' }
    }
    return { ok: false, code: 'network', message: '无法连接 DeepSeek 余额接口，请检查网络或 API 地址。' }
  }
  let text = ''
  try {
    text = await response.text()
  } catch {
    return { ok: false, code: 'network', message: '读取 DeepSeek 余额响应失败。' }
  }
  if (!response.ok) return { ok: false, ...classifyHttpError(response.status) }
  let payload
  try {
    payload = JSON.parse(text)
  } catch {
    return { ok: false, code: 'parse', message: 'DeepSeek 余额接口返回了无法解析的内容。' }
  }
  try {
    return { ok: true, ...parseDeepSeekBalance(payload), fetchedAt: new Date().toISOString() }
  } catch (error) {
    return { ok: false, code: 'parse', message: error?.message || '余额接口返回格式异常。' }
  }
}

function describeKeySource(source) {
  if (source === 'file') return '凭据库'
  if (source === 'env') return '环境变量'
  return source || null
}

async function credentialsOf(ctx) {
  const optional = ctx?.get?.('credentials')
  return optional || ctx?.credentials || null
}

export async function describeApiKey(ctx, ref) {
  const credentials = await credentialsOf(ctx)
  if (credentials && typeof credentials.describe === 'function') {
    try {
      const info = await credentials.describe(ref)
      return {
        ref,
        configured: Boolean(info?.configured),
        source: describeKeySource(info?.source),
        writable: info?.writable !== false,
        credentialsAvailable: true,
      }
    } catch {
      // fall through to process.env
    }
  }
  const fromEnv = process.env[ref]
  return {
    ref,
    configured: Boolean(fromEnv),
    source: fromEnv ? '环境变量' : null,
    writable: false,
    credentialsAvailable: Boolean(credentials),
  }
}

export async function resolveApiKey(ctx, ref) {
  const credentials = await credentialsOf(ctx)
  if (credentials && typeof credentials.resolve === 'function') {
    try {
      const hit = await credentials.resolve(ref)
      if (hit?.value) return { key: String(hit.value).trim(), source: describeKeySource(hit.source) || '凭据库' }
    } catch {
      // fall through to environment
    }
  }
  const fromEnv = process.env[ref]
  return fromEnv ? { key: fromEnv, source: '环境变量' } : null
}

let balanceCache = null

function clearBalanceCache() {
  balanceCache = null
}

function balanceSignature(settings) {
  return `${settings.apiKeyRef}|${settings.apiBaseUrl}`
}

async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('请求体过大。'), { status: 413 })
    chunks.push(chunk)
  }
  if (!size) return {}
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!isObject(value)) throw new Error('not object')
    return value
  } catch {
    throw Object.assign(new Error('请求体不是合法 JSON 对象。'), { status: 400 })
  }
}

function json(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(value))
}

async function getBalance(ctx, settings, force = false) {
  const resolved = await resolveApiKey(ctx, settings.apiKeyRef)
  if (!resolved) {
    return {
      ok: false,
      code: 'no-key',
      message: `未配置 API Key：请在 DSH 凭据中设置 ${settings.apiKeyRef}，或在 Token Studio 设置里填写。`,
    }
  }
  const signature = `${balanceSignature(settings)}|${createHash('sha256').update(resolved.key).digest('hex').slice(0, 16)}`
  const now = Date.now()
  if (!force && balanceCache && balanceCache.signature === signature && now - balanceCache.at < BALANCE_CACHE_MS) {
    return { ...balanceCache.result, cached: true, source: resolved.source }
  }
  const result = await fetchDeepSeekBalance({
    apiKey: resolved.key,
    baseUrl: settings.apiBaseUrl,
    timeoutMs: settings.requestTimeoutMs,
  })
  if (result.ok) {
    balanceCache = { signature, at: now, result }
  }
  return { ...result, source: resolved.source, cached: false }
}

export function registerRoutes(ctx) {
  return ctx.webServer.register({
    kind: 'prefix',
    path: BASE,
    // DSH 0.2.2+: route admission belongs to WebServer, not Connection.
    auth: 'required',
    async handler(req, res) {
      try {
        const url = new URL(req.url, 'http://x')
        const path = url.pathname.slice(BASE.length) || '/'
        const method = req.method || 'GET'

        if (path === '/api/health' && method === 'GET') {
          return json(res, 200, { ok: true, version: VERSION })
        }
        if (path === '/api/settings' && method === 'GET') {
          const settings = loadSettings()
          return json(res, 200, {
            ok: true,
            version: VERSION,
            settings,
            keyInfo: await describeApiKey(ctx, settings.apiKeyRef),
          })
        }
        if (path === '/api/settings' && method === 'POST') {
          const body = await readJson(req)
          const allowed = new Set(Object.keys(DEFAULT_SETTINGS))
          const unknown = Object.keys(body).filter((key) => !allowed.has(key))
          if (unknown.length) return json(res, 400, { ok: false, code: 'unknown-setting', message: `未知设置项：${unknown.join(', ')}` })
          const previous = loadSettings()
          const next = saveSettings({ ...previous, ...body }, previous)
          if (previous.apiKeyRef !== next.apiKeyRef || previous.apiBaseUrl !== next.apiBaseUrl) clearBalanceCache()
          return json(res, 200, {
            ok: true,
            version: VERSION,
            settings: next,
            keyInfo: await describeApiKey(ctx, next.apiKeyRef),
          })
        }
        if (path === '/api/key' && method === 'POST') {
          const body = await readJson(req)
          const settings = loadSettings()
          const credentials = await credentialsOf(ctx)
          if (!credentials || typeof credentials.set !== 'function' || typeof credentials.unset !== 'function') {
            return json(res, 503, { ok: false, code: 'no-credentials', message: '当前 DSH 没有可用的凭据服务，无法保存 API Key。' })
          }
          try {
            if (body.action === 'unset') {
              await credentials.unset(settings.apiKeyRef)
            } else {
              const value = typeof body.value === 'string' ? body.value.trim() : ''
              if (!value) return json(res, 400, { ok: false, code: 'empty-key', message: 'API Key 不能为空。' })
              await credentials.set(settings.apiKeyRef, value)
            }
          } catch (error) {
            return json(res, 400, { ok: false, code: 'key-write-failed', message: '保存 API Key 失败；请检查 DSH 凭据设置。' })
          }
          clearBalanceCache()
          return json(res, 200, { ok: true, version: VERSION, keyInfo: await describeApiKey(ctx, settings.apiKeyRef) })
        }
        if (path === '/api/balance' && method === 'GET') {
          const settings = loadSettings()
          const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true'
          const keyInfo = await describeApiKey(ctx, settings.apiKeyRef)
          const balance = await getBalance(ctx, settings, force)
          return json(res, 200, { ok: balance.ok !== false, keyInfo, balance })
        }
        json(res, 404, { ok: false, code: 'not-found', message: 'not found' })
      } catch (error) {
        json(res, error?.status || 500, { ok: false, code: 'internal', message: error?.message || '内部错误' })
      }
    },
  })
}

export function apply(ctx) {
  ctx.effect(() => registerRoutes(ctx), 'token-studio: routes')
}
