# Test Report — v1.0.0 (2026-12-29)
- Core logic: `node tests/core.test.js` — 14/14 passed (date parsing incl. invalid dates, dual-expiry precedence, status tiers, progress clamping, validation, FEFO sort, eat-first window, stats/waste ledger, batch parsing, filters/sorts, CSV escaping, 500-case fuzz on days-left/status).
- Syntax: `node --check app.js core.js` passed.
- DOM contract: all `$('id')` references exist in index.html (`undoBtn` is created dynamically by the toast).
- Local HTTP: index/styles/app/core/manifest/sw/icon/preview all 200; title correct.
- Secret scan: no matches. Zero external URLs in app code.
- Not verified (no headless browser in this environment): multi-width screenshots (320–1920), real-device touch, clipboard, PWA install prompt, Lighthouse. Preview image is a rendered illustration with fictional data, not a screenshot.
