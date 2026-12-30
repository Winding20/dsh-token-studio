'use strict'

/**
 * Decide whether a low-balance browser notification should be emitted.
 * Cooldown is tracked by the client, this function owns the policy.
 */
function shouldSendBalanceAlert({ tone, lastTone, lastAt, now, cooldownMs, settings }) {
  if (!settings?.notifyEnabled) return false
  if (tone !== 'low' && tone !== 'critical') return false
  if (tone === 'low' && !settings.notifyLowBalance) return false
  if (tone === 'critical' && !settings.notifyCriticalBalance) return false
  if (!Number.isFinite(now)) return false
  const cooldown = Number.isFinite(Number(cooldownMs)) ? Number(cooldownMs) : 0
  if (lastTone === tone && Number.isFinite(Number(lastAt)) && now - Number(lastAt) < cooldown) return false
  return true
}

module.exports = { shouldSendBalanceAlert }
