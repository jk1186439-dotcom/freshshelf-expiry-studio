# FreshShelf · 鲜仓

A free, no-signup expiry & opened-date keeper for your fridge, medicine box and skincare shelf. Everything runs locally in your browser — no uploads, no account, works offline as a PWA.

**Live demo:** https://jk1186439-dotcom.github.io/freshshelf-expiry-studio/

![Preview illustration with fictional sample data](assets/preview.png)

## Features
- **Eat-first list (FEFO)** — items expiring within 30 days, sorted by earliest effective expiry, one-tap copy to share with family/roommates.
- **Dual expiry tracking** — printed expiry date *and* opened date + days-after-opening; the earlier one wins (great for skincare and medicine).
- **Batch paste import** — paste lines like `牛奶 2027-01-05 2盒 冰箱` or `面霜 开封2026-12-20 90天`; dates, quantities and locations are parsed automatically.
- **Money at risk & waste ledger** — see how much value expires within 7 days, and log used/wasted items to see what waste costs you.
- Search, category/location/status filters, five sort modes, shelf-life progress bars, undo for destructive actions.
- JSON backup export/import, CSV export, light/dark/system themes, liquid-glass UI, reduced-motion support, mobile-first (touch targets ≥ 40px).

## Privacy
All data stays in your browser's localStorage. There are zero network requests for your data and zero third-party dependencies.

## Run locally
```bash
python3 -m http.server 8000   # then open http://localhost:8000
node tests/core.test.js       # 14 core-logic tests
```

## Tech
Vanilla HTML/CSS/JS, no build step. `core.js` is pure logic shared by the page and Node tests.

## Notes
Expiry judgement follows the date printed on packaging; for medicine, follow medical advice. Sample data in the app is fictional.

## License
MIT
