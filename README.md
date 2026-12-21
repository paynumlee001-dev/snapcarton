# SnapCartOn 🛒

**Scan the shelf. Know the real price.**

SnapCartOn turns a photo of a grocery receipt, a shelf discount tag or a weekly flyer into a
structured, editable cart — then tracks that cart against a target amount, so a coupon minimum
or a free-shipping threshold is met exactly.

Built with **Grok Vision** (`grok-4.7`), React 19, Vite and Vercel Serverless Functions.

[![MIT licensed](https://img.shields.io/badge/license-MIT-17703c.svg)](LICENSE)
[![CI](https://github.com/paynumlee001-dev/snapcarton/actions/workflows/ci.yml/badge.svg)](https://github.com/paynumlee001-dev/snapcarton/actions/workflows/ci.yml)

**Live demo → https://snapcarton.vercel.app** — demo mode is on, so the three samples work with no API key.

<img src="docs/screenshot-home.png" alt="SnapCartOn: scan a photo, extract items with Grok Vision, hit a target amount" width="1000">

---

## Why Grok Vision

Grocery pricing is a visual problem, and the hard part is not reading text — it is reading the
**relationship between numbers**. A shelf tag says `정상가 2,980원` above `1,788원` with a red
`40%` circle; a receipt prints `SOURDOUGH BREAD 4.79` with `MEMBER 20% OFF −1.20` on the next
line; a flyer writes `was $14.99 → $9.99` and expects you to notice the missing `$` on the first
price.

A classic OCR pipeline returns those as loose strings and leaves the interpretation to regexes.
Grok Vision reads the whole layout at once and can be asked for exactly the decision we need:

```json
{
  "currency": "USD",
  "items": [
    { "name": "Sourdough Bread", "qty": 1, "unit": "24 oz", "listPrice": 5.99, "discountPercent": 20, "price": 4.79 }
  ]
}
```

So the model does what it is good at — understanding a messy photo of a price — and every
calculation after that (discount maths, savings, totals, the progress bar) happens in plain,
unit-tested TypeScript. Nothing on screen is a number you cannot check by hand.

### Why not just OCR + regex?

| | OCR → regex | Grok Vision → JSON |
|---|---|---|
| Korean shelf tags (`정상가` / `판매가` / `할인율`) | needs a hand-written grammar per market | read as prices and percentages directly |
| Quantity lines (`2 @ 4.29`) | easy to multiply by mistake | `qty: 2`, per-unit price kept |
| Mixed layouts (receipt, tag, flyer) | three parsers | one prompt |
| Multi-buy and "was/now" blocks | fragile | included in the same schema |

## Features

- **Photo → cart.** Drag & drop, file picker, phone camera, or paste a screenshot (Ctrl/⌘ + V). The image is resized to 1600px in
  the browser before upload, so a 12MP photo becomes a ~400 KB request.
- **Structured extraction.** Item name, quantity, pack size, regular price, discount rate and
  paid price, with the paid price, rate and regular price reconciled against each other.
- **Currency-aware reading.** The scan prompt follows the cart's display currency, so the model
  looks for the right labels first: in ₩ mode Korean tag vocabulary (정상가 / 판매가 / 할인율, `원`,
  `1+1`), in $ mode US receipt shapes (`$`, cents, a separate sales-tax line, `2 for $6.00`).
  The currency printed on the photo still wins, and a request without a currency keeps the old
  USD default.
- **Review before you commit.** Nothing is added to the cart until you press `+` on a line or
  "Add all". Every line is editable afterwards.
- **Hand entry that explains itself.** The form under the cart adds an item by hand with name,
  regular price, discount % and quantity. While typing it shows the paid price per unit
  (`20% off ₩10,000 → ₩8,000 each · 3 × ₩8,000 = ₩24,000`), and a field that cannot be used —
  no name, a price not above 0, a discount outside 0–100, a quantity under 1 — is marked and
  explained instead of the Add button doing nothing.
- **Target tracker.** Set a coupon minimum or free-shipping threshold (₩ or $), see the progress
  bar, the amount still missing and the overshoot when you pass it.
- **One cart, two currencies.** ₩ and $ switch with one click and the amounts are converted, not
  just relabelled. The cart keeps every amount in won, so nothing you typed or a receipt printed is
  overwritten and toggling back and forth cannot drift. There is no live exchange-rate feed: USD
  figures are marked `≈` next to a reference rate you can edit (default: the Seoul 15:30 rate of
  2026-12-08), and the won amount is always shown as the base.
- **Savings, not just totals.** Cart total, regular total, amount saved and percent saved.
- **Take the list with you.** "Copy list" puts the extracted items and their totals on the
  clipboard as plain text, ready for a shopping list or a message.
- **Export it.** From the same row — or from the cart — download the items as `CSV` (RFC 4180
  quoting, UTF-8 BOM so Excel shows Korean names correctly) or `JSON` (metadata, items, totals,
  cart target), for a spreadsheet, a budget app or a script. A converted cart export names the
  display currency in the file name (`snapcarton-cart-USD-20261210-1610.csv`) and ends with a
  short notice under the rows — amounts stored in ₩, shown in $, the reference rate
  (`$1 = ₩1,320`) and "approximately converted" — so the numbers cannot be mistaken for what was
  actually charged. The notice sits in columns A/B and the money cells stay numbers, so `SUM`
  still works.
- **Restore it.** `Import` in the cart footer takes a JSON file back in: a `JSON` export
  (`snapcarton-cart-*.json`), a damaged-cart backup (`snapcarton-cart-backup-*.json`), or the
  stored cart itself. Amounts are converted back to won at the rate the file recorded, so a cart
  exported while shown in dollars returns to the won it came from (marked `≈`). Nothing is replaced
  on the strength of a file pick alone: a confirmation shows how many lines the file holds, and a
  cart that is not empty is copied to `snapcarton.cart.backup.v1` first, with the usual banner
  offering its download. A file that is empty, is not JSON, is not a SnapCartOn cart, holds no
  readable line, or comes from a newer schema is refused with a sentence rather than the cart
  being half-replaced; unreadable lines are skipped and counted.
- **Bilingual.** Opens in English; one click switches the whole UI to Korean.
- **Demo mode.** Three built-in samples (US receipt, Korean shelf tags, weekly flyer) replay a
  recorded Grok Vision result, so the app is fully usable with no API key.
- **BYOK.** Paste your own xAI key in the settings; it lives in your browser's `localStorage` and
  is only sent with your scan requests.
- **Remembers your cart.** Cart, target, currency and language persist in `localStorage`.
- **Repairs a damaged cart instead of losing it.** If the stored cart is not valid JSON, is in a
  shape this version cannot read, comes from a newer version, or has lines that cannot be parsed,
  the raw text is copied to `snapcarton.cart.backup.v1` before anything overwrites it, the readable
  part is restored, and a bilingual banner says what happened: how many lines were skipped, when
  the original was kept, a JSON download of the original, a preview of it, and buttons to dismiss
  the notice or clear the backup (two taps). The notice also returns on a later visit while a
  backup is still waiting to be cleared.
- **Light & dark**, keyboard and screen-reader friendly, thumb-sized controls on narrow screens
  (verified at 360px and 390px: targets 32–40px, no horizontal overflow).
- **Keyboard & screen reader details.** Tab stays inside the API-key dialog and Escape closes
  it, returning focus to the button that opened it; a restore confirmation takes focus and
  Escape cancels it; editing a cart line starts in the item field and Enter saves, Escape
  cancels; scanning, clear-cart and copy/import results are announced through polite live
  regions, and per-item buttons name their item ("Decrease Milk quantity"). The page `lang`
  follows the language toggle.

## Screens

| Scan result | Cart filled to target |
|---|---|
| <img src="docs/screenshot-scan.png" alt="Extracted items from a receipt photo" width="480"> | <img src="docs/screenshot-cart-full.png" alt="Cart with 84% of a $50 target" width="480"> |

| Korean shelf tags (mobile) | BYOK settings | Dark mode |
|---|---|---|
| <img src="docs/screenshot-mobile-scan.png" alt="Korean discount tags scanned on a phone" width="240"> | <img src="docs/screenshot-settings.png" alt="xAI API key settings modal" width="380"> | <img src="docs/screenshot-dark.png" alt="Dark color scheme" width="380"> |

## Quick start

```bash
npm install
npm run dev      # http://localhost:5173
```

`npm run dev` runs the real serverless handler through a small Vite middleware, so the BYOK flow
behaves exactly as it does on Vercel. With no key configured the app starts in demo mode — the
three samples work immediately.

```bash
npm run build    # typecheck + production build into dist/
npm test         # 265 unit tests (vitest)
npm run samples  # regenerate the sample photos and their demo data
```

Optional: `cp .env.example .env` and add `XAI_API_KEY=…` to scan real photos without entering a
key in the UI.

## Deploy to Vercel

1. Import this repository at [vercel.com/new](https://vercel.com/new). The Vite framework preset
   is detected automatically; `vercel.json` sets the output directory and the function timeout.
2. *(Optional)* Add `XAI_API_KEY` under **Settings → Environment Variables** so visitors can scan
   without their own key. Without it, demo mode and BYOK both still work.
3. Deploy. `/api/analyze` is picked up as a serverless function, which also solves browser CORS:
   the browser never calls `api.x.ai` directly.

`XAI_MODEL` overrides the model (default `grok-4.7`), and `XAI_API_BASE` points the function at a
gateway or a local mock during development.

## How it works

```
┌──────────────┐   resized JPEG   ┌────────────────────┐   image + JSON prompt   ┌──────────────┐
│  React app   │ ───────────────▶ │  api/analyze.ts    │ ──────────────────────▶ │  xAI API     │
│  (browser)   │                  │  Vercel Function   │   POST /v1/responses    │  grok-4.7    │
│              │ ◀─────────────── │  key: server|BYOK  │ ◀────────────────────── │  (vision)    │
└──────────────┘   model text     └────────────────────┘        JSON text         └──────────────┘
       │
       ├─ src/lib/parse.ts   text → validated items (prices reconciled, errors typed)
       ├─ src/lib/cart.ts    cart, totals, savings, target progress
       ├─ src/lib/currency.ts won base ↔ display currency at a reference rate
       └─ src/lib/storage.ts cart + key in localStorage only
```

**API notes** (verified against the xAI docs on 2026-12-06)

- Model: `grok-4.7` is the current general model and accepts image input — the
  [image understanding guide](https://docs.x.ai/docs/guides/image-understanding) uses it in every
  example. Older ids such as `grok-2-vision-1212` are no longer in the
  [model list](https://docs.x.ai/docs/models), so they are not used here.
- Endpoint: `POST /v1/responses` is xAI's primary interface. The docs describe
  `POST /v1/chat/completions` as the OpenAI-compatible predecessor and mark it deprecated, so the
  function calls the Responses API first and falls back to Chat Completions only if that endpoint
  is unavailable (404/405/400) or returns no text. Both paths are covered by tests.
- Images: JPEG, PNG or WebP data URLs up to 25 MB, `detail: "high"`. The client sends ~1600px JPEGs.

| Path | What it does |
|---|---|
| `api/analyze.ts` | POST scan proxy + GET capability probe; key resolution, validation, timeout, per-instance rate limit |
| `src/lib/parse.ts` | tolerant JSON extraction and price reconciliation (`listPrice` ⇄ `discountPercent` ⇄ `price`) |
| `src/lib/cart.ts` | add/merge/update lines, totals, savings, target progress |
| `src/lib/export.ts` | CSV (RFC 4180 + BOM) and JSON export documents, file names |
| `src/lib/import.ts` | reading an export, a backup or a stored cart back into a cart (validation, won conversion) |
| `src/lib/download.ts` | blob → object URL → hidden anchor download, always revoked |
| `src/lib/prompt.ts` | the extraction prompt (schema + rules, including Korean tag vocabulary) |
| `src/lib/image.ts` | canvas downscale to 1600px JPEG |
| `src/lib/i18n.ts` | English/Korean message catalogue |
| `src/lib/focus.ts` | dialog tab-wrap rule and focusable-element lookup |
| `src/data/demoSamples.ts` | generated demo results that match the sample photos byte for byte |
| `scripts/make_samples.py` | draws `public/samples/*.png` and writes the demo data from one source |

## Tests

```
tests/parse.test.ts         · 37 tests — number parsing, price reconciliation, tolerant JSON, response shapes
tests/cart.test.ts          · 41 tests — merging, editing, totals, target progress, hand entry validation and preview, formatting
tests/export.test.ts        · 24 tests — RFC 4180 CSV + BOM, conversion notice, JSON shape, file names, download trigger
tests/cart-import.test.ts   · 37 tests — export/backup/stored-cart restore, won conversion, unreadable and newer files, line limits
tests/cart-currency.test.ts · 18 tests — ₩ ⇄ $ display, reference rate, migration of stored carts
tests/handler.test.ts       · 14 tests — key resolution, request shape, fallback, errors, rate limit, currency prompt
tests/currency.test.ts      · 11 tests — rate bounds, money conversion and rounding
tests/parse-currency.test.ts · 10 tests — currency marks, thousands commas, ranges, messy currency labels
tests/storage.test.ts       · 10 tests — saved cart/currency/language and API key handling
tests/storage-recovery.test.ts · 28 tests — corrupt JSON, bad shapes, newer schema, partial carts, backup kept/merged/cleared, download file
tests/clipboard.test.ts     ·  9 tests — paste/drop payload picking, protecting text fields
tests/prompt-currency.test.ts · 6 tests — ₩/$ reading hints, order and default currency
tests/summary.test.ts       ·  4 tests — plain-text export of a scan
tests/api-client.test.ts    ·  4 tests — the currency sent with a scan request and its errors
tests/focus.test.ts         ·  7 tests — Tab wrapping at the edges of a dialog, outside focus, empty and single-control dialogs
tests/i18n.test.ts          ·  5 tests — en/ko key parity, placeholders, interpolation, every literal key a component asks for
```

`npm test` runs all 265. The serverless handler is tested against mocked xAI responses in both
formats; a live call needs an API key and was verified separately through the mock server built
into the development loop.

CI (`.github/workflows/ci.yml`) runs `npm ci`, `npm test` and `npm run build` on every push to
`main` and on every pull request.

## Privacy

- Photos are sent to this app's own serverless function and then to `api.x.ai`, only to run the
  scan you asked for.
- The server does not store images, keys or carts, and the key is never logged.
- A BYOK key and the cart live in your browser's `localStorage` and nowhere else. If the stored
  cart cannot be read, its original text is copied to `snapcarton.cart.backup.v1` in the same
  browser first, and you decide whether to download or clear it.
- Demo mode makes no network request at all.

## License

MIT. The bundled Inter typeface is licensed under the SIL Open Font License (see
`public/fonts/OFL.txt`).

Built for the **Grok for Builders** program — and for the weekly shop.
