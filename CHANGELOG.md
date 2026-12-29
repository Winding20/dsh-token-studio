# Changelog

## 0.1.0

- Initial release.
- Header badge: DeepSeek official API balance + current session token total.
- Sidebar dashboard: balance breakdown, token buckets, cache-hit rate, optional context pressure.
- DIY settings persisted under `DSH_HOME/token-studio/settings.json`.
- DSH credential integration for `DEEPSEEK_API_KEY` (configurable reference); API key never returned to the browser.
- Authenticated host routes; host-side balance cache; manual force refresh.
- Theme / accent color / density / header content / token breakdown / thresholds / privacy mask / refresh policy / currency.
- Minimal, Standard, and Analytics presets.
- Build + unit tests.
