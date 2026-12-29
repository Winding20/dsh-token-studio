# Token Studio

A highly customizable DeepSeek Harness (DSH) dashboard for the current session's token usage and the DeepSeek official API balance.

> Community plugin. Not an official DeepSeek plugin.

## Features

- Header badge with DeepSeek API balance and current-session token total
- Sidebar dashboard: balance breakdown, token buckets, cache-hit rate, optional context pressure
- High DIY settings: visibility toggles, header content, token breakdown, refresh policy, thresholds, theme, accent color, density, privacy mask, credential reference and API base URL
- Secure-by-design host bridge: the API key is read through DSH credentials and never returned to the browser
- No model calls, no session writes, no telemetry, no balance-request token cost

## Install

```bash
dsh plugin --profile web add github:<your-github-user>/dsh-token-studio
```

Local development:

```bash
dsh plugin --profile web add link:B:/path/to/dsh-token-studio
```

## Data and limits

- Balance comes from the DeepSeek official API `GET /user/balance`.
- Tokens come from the current session's `tokenUsage` projection; context comes from `contextPressure`.
- Current session only. No cross-session history, cost estimation, or third-party balance endpoints.
- Requires DSH `>=0.2.1-rc.2 <0.3.0`.
- Chinese UI.

## Development

```bash
npm install
npm test
npm run build
```

MIT licensed. See [LICENSE](LICENSE).
