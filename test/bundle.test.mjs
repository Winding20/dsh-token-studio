import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

test('manifest: bundle, client, files and keywords', () => {
  assert.equal(pkg.name, 'dsh-token-studio')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.main, 'src/host.js')
  assert.equal(pkg.exports['./client'], './dist/client.js')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(pkg.engines.dsh, '^0.4.0-rc.2')
  assert.ok(pkg.files.includes('dist'))
  assert.ok(pkg.files.includes('shared'))
  assert.ok(pkg.files.includes('cordis.patch.yml'))
  assert.ok(pkg.keywords.includes('dsh-plugin'))
  assert.ok(existsSync(join(root, 'dist/client.js')))
  assert.ok(statSync(join(root, 'dist/client.js')).size > 5000)
})

test('client bundle: lazy factory and allowed require set', () => {
  const code = readFileSync(join(root, 'dist/client.js'), 'utf8')
  assert.ok(code.startsWith('window.__ModuleLoader__.load({ id: "dsh-token-studio", factory: (require) => {'))
  assert.equal(code.includes('hooks:{theme:'), false)
  assert.equal(code.includes('hooks: { theme:'), false)
  const requires = [...code.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g)].map((match) => match[1])
  const bad = requires.filter((spec) => !['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client'].includes(spec))
  assert.deepEqual(bad, [])
  assert.equal(/\bimport\s*\(/.test(code), false)
  assert.equal(code.includes('sk-status-key'), false)
  assert.equal(code.includes('sk-new-secret'), false)
})

test('README and cordis patch are present for packaging', () => {
  const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
  assert.ok(patch.includes('id: token-studio'))
  assert.ok(patch.includes("name: 'dsh-token-studio'"))
  assert.ok(existsSync(join(root, 'README.md')))
  assert.ok(existsSync(join(root, 'README.en.md')))
  assert.ok(existsSync(join(root, 'LICENSE')))
  assert.ok(existsSync(join(root, 'icon.svg')))
})
