import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { sumSessionTokenUsage, tokenUsageForSession } = require('../shared/token-metrics.cjs')

test('history: sums list summaries and live projections exactly once', () => {
  const sessions = {
    byId: {
      current: {
        projectionValues: {
          tokenUsage: { uncachedInputTokens: 10, cacheReadTokens: 20, cacheWriteTokens: 3, outputTokens: 5 },
        },
      },
      old: {
        projectionValues: {
          tokenUsage: { uncachedInputTokens: 100, cacheReadTokens: 200, cacheWriteTokens: 30, outputTokens: 50 },
        },
      },
      unopened: {},
      subagent: {
        parentId: 'current',
        projectionValues: {
          tokenUsage: { uncachedInputTokens: 1, cacheReadTokens: 2, cacheWriteTokens: 3, outputTokens: 4 },
        },
      },
    },
    projectionsBySession: {
      current: {
        values: {
          tokenUsage: { uncachedInputTokens: 11, cacheReadTokens: 21, cacheWriteTokens: 4, outputTokens: 6 },
        },
      },
      extra: {
        values: {
          tokenUsage: { uncachedInputTokens: 7, cacheReadTokens: 8, cacheWriteTokens: 9, outputTokens: 10 },
        },
      },
    },
  }

  const result = sumSessionTokenUsage(sessions)
  assert.equal(result.sessionCount, 4)
  assert.deepEqual(result.usage, {
    uncachedInputTokens: 119,
    cacheReadTokens: 231,
    cacheWriteTokens: 46,
    outputTokens: 70,
  })
})

test('history: empty or missing projections stay at zero', () => {
  assert.deepEqual(sumSessionTokenUsage({}), {
    usage: { uncachedInputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 },
    sessionCount: 0,
  })
  const sessions = { byId: { blank: {}, legacy: { projectionValues: {} } } }
  assert.equal(tokenUsageForSession(sessions, 'blank'), null)
  assert.equal(sumSessionTokenUsage(sessions).sessionCount, 0)
})
