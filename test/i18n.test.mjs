import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { translateText } = require('../shared/i18n.cjs')
const host = await import('../src/host.js')

test('i18n: static and dynamic UI strings translate to English', () => {
  assert.equal(translateText('设置已保存', 'en'), 'Settings saved')
  assert.equal(translateText('04 · 刷新与提醒', 'en'), '04 · Refresh and alerts')
  assert.equal(translateText('已统计 3 个有 Token 数据的会话。', 'en'), 'Sessions with token usage: 3.')
  assert.equal(translateText('Key 来源：凭据库 · ', 'en'), 'Key source: Credentials store · ')
  assert.equal(translateText('浏览器通知权限：已授权', 'en'), 'Browser notification permission: Granted')
  assert.equal(translateText('Token Studio 0.2.0 · 社区插件，非 DeepSeek 官方。', 'en'), 'Token Studio 0.2.0 · Community plugin, not affiliated with DeepSeek.')
  assert.equal(translateText('这是用户自定义标题', 'en'), '这是用户自定义标题')
  assert.equal(translateText('设置已保存', 'zh'), '设置已保存')
})

test('settings: language defaults to Chinese and accepts English', () => {
  assert.equal(host.normalizeSettings({}).language, 'zh')
  assert.equal(host.normalizeSettings({ language: 'en' }).language, 'en')
  assert.equal(host.normalizeSettings({ language: 'fr' }).language, 'zh')
})
