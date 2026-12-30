'use strict'

const TOKEN_FIELDS = [
  'uncachedInputTokens',
  'cacheReadTokens',
  'cacheWriteTokens',
  'outputTokens',
]

function asUsage(value) {
  return value && typeof value === 'object' ? value : null
}

function tokenUsageForSession(sessions, sessionId) {
  if (!sessions || !sessionId) return null
  const fromProjection = asUsage(sessions.projectionsBySession?.[sessionId]?.values?.tokenUsage)
  if (fromProjection) return fromProjection
  return asUsage(sessions.byId?.[sessionId]?.projectionValues?.tokenUsage)
}

function addUsage(totals, usage) {
  for (const field of TOKEN_FIELDS) {
    const value = Number(usage?.[field])
    if (Number.isFinite(value)) totals[field] += value
  }
}

/**
 * Sum tokenUsage over every known session exactly once.
 * The live projection snapshots are preferred; list summaries fill in sessions
 * that have not been opened/attached in this page.
 */
function sumSessionTokenUsage(sessions) {
  const usage = Object.fromEntries(TOKEN_FIELDS.map((field) => [field, 0]))
  const seen = new Set()
  let sessionCount = 0

  const collect = (id, value) => {
    if (!usage || seen.has(id)) return
    const current = asUsage(value)
    if (!current) return
    seen.add(id)
    sessionCount += 1
    addUsage(usage, current)
  }

  for (const id of Object.keys(sessions?.byId || {})) {
    collect(id, tokenUsageForSession(sessions, id))
  }
  for (const [id, projection] of Object.entries(sessions?.projectionsBySession || {})) {
    collect(id, projection?.values?.tokenUsage)
  }

  return { usage, sessionCount }
}

module.exports = {
  TOKEN_FIELDS,
  tokenUsageForSession,
  sumSessionTokenUsage,
}
