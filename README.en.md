# Token Studio

A highly customizable DeepSeek Harness (DSH) dashboard for the current session's token usage and the DeepSeek official API balance.

> Community plugin. Not an official DeepSeek plugin.

## Features

- Header badge with DeepSeek API balance and current-session token total
- Sidebar dashboard: balance breakdown, token buckets, cache-hit rate, optional context pressure
- History card: aggregated token usage across all visible sessions, including the current session and subagents, de-duplicated per session
- Low-balance alerts: optional browser notifications below the yellow/red balance thresholds, with cooldown and separate toggles
- Chinese / English interface switch; defaults to Chinese
- High DIY settings: visibility toggles, header content, token breakdown, refresh policy, thresholds, theme, accent color, density, privacy mask, credential reference and API base URL
- Secure-by-design host bridge: the API key is read through DSH credentials and never returned to the browser
- No model calls, no session writes, no telemetry, no balance-request token cost

## Install

```bash
dsh plugin --profile web add github:Winding20/dsh-token-studio
```

Local development:

```bash
dsh plugin --profile web add link:B:/path/to/dsh-token-studio
```

## Data and limits

- Balance comes from the DeepSeek official API `GET /user/balance`.
- Tokens come from the current session's `tokenUsage` projection; context comes from `contextPressure`.
- Current-session and history aggregation are shown separately. No deleted/other-device usage, cost estimation, or third-party balance endpoints.
- Balance alerts use the official DeepSeek balance and thresholds; they are not a monthly spend budget. Browser notifications require the local DSH page to stay open and permission to be granted.
- Requires DSH `^0.4.0-rc.2`.
- Chinese / English UI switch; defaults to Chinese and does not automatically follow the DSH shell language.

## Development

```bash
npm install
npm test
npm run build
```

MIT licensed. See [LICENSE](LICENSE).
