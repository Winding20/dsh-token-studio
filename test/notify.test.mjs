import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { shouldSendBalanceAlert } = require('../shared/alert-policy.cjs')
const host = await import('../src/host.js')

const base = {
  notifyEnabled: true,
  notifyLowBalance: true,
  notifyCriticalBalance: true,
}

test('notifications: only enabled low/critical alerts are sent', () => {
  assert.equal(shouldSendBalanceAlert({ tone: 'low', settings: base, now: 1000 }), true)
  assert.equal(shouldSendBalanceAlert({ tone: 'critical', settings: base, now: 1000 }), true)
  assert.equal(shouldSendBalanceAlert({ tone: 'ok', settings: base, now: 1000 }), false)
  assert.equal(shouldSendBalanceAlert({ tone: 'low', settings: { ...base, notifyEnabled: false }, now: 1000 }), false)
  assert.equal(shouldSendBalanceAlert({ tone: 'low', settings: { ...base, notifyLowBalance: false }, now: 1000 }), false)
  assert.equal(shouldSendBalanceAlert({ tone: 'critical', settings: { ...base, notifyCriticalBalance: false }, now: 1000 }), false)
})

test('notifications: cooldown suppresses same alert and allows level change or expiry', () => {
  const cooldownMs = 360_000
  assert.equal(shouldSendBalanceAlert({ tone: 'low', lastTone: 'low', lastAt: 1000, now: 2000, cooldownMs, settings: base }), false)
  assert.equal(shouldSendBalanceAlert({ tone: 'low', lastTone: 'low', lastAt: 1000, now: 1000 + cooldownMs, cooldownMs, settings: base }), true)
  assert.equal(shouldSendBalanceAlert({ tone: 'critical', lastTone: 'low', lastAt: 1000, now: 2000, cooldownMs, settings: base }), true)
  assert.equal(shouldSendBalanceAlert({ tone: 'low', lastTone: 'critical', lastAt: 1000, now: 2000, cooldownMs, settings: base }), true)
})

test('settings: notification fields normalize and cooldown is clamped', () => {
  const defaults = host.normalizeSettings({})
  assert.equal(defaults.notifyEnabled, false)
  assert.equal(defaults.notifyLowBalance, true)
  assert.equal(defaults.notifyCriticalBalance, true)
  assert.equal(defaults.notificationCooldownMinutes, 360)
  assert.equal(host.normalizeSettings({ notifyEnabled: true, notifyLowBalance: false, notifyCriticalBalance: false, notificationCooldownMinutes: 1 }).notificationCooldownMinutes, 360)
  assert.equal(host.normalizeSettings({ notifyEnabled: true, notificationCooldownMinutes: 5 }).notificationCooldownMinutes, 5)
  assert.equal(host.normalizeSettings({ notifyEnabled: true, notificationCooldownMinutes: 20000 }).notificationCooldownMinutes, 360)
  assert.equal(host.normalizeSettings({ notifyEnabled: 'yes' }).notifyEnabled, false)
})
