# Changelog

## 0.2.0

- Add a history card that aggregates token usage across all sessions visible to DSH, including the current session and subagents, with per-session de-duplication and a display toggle.
- Add low-balance browser notifications based on the official DeepSeek balance and the yellow/red thresholds, with separate toggles, a cooldown, permission status, and a required-permission flow.
- Add a full Chinese / English interface switch in Appearance; all plugin panels, settings, errors, confirmations, and browser notifications follow the selected language.
- Keep cost estimation out of the plugin; alerts are based on official balance thresholds rather than estimated spend.
- Add tests for history aggregation, notification policy, notification settings, and localization.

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
