# Changelog

## 0.1.1

- Adapt to DSH 0.4.0-rc.2.
- Update the `engines.dsh` requirement to `^0.4.0-rc.2`.
- Remove the obsolete `connection.requestRejection` route check and rely on the WebServer `auth: 'required'` admission contract.
- Remove the private theme hook source; use the standard `useTheme` slot prop introduced in DSH 0.2.3-alpha.2.
- Rebuild the client bundle for the current DSH client module loader.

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
