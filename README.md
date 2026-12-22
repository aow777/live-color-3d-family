# Live Color 3D — family test copy

This repository is a friends-and-family test copy of [Live Color 3D](https://github.com/aow777/live-color-3d). The original `main` branch stays untouched.

Customers color a model with Bambu PLA Palette CMYKW, get a quote, and submit a **Pay William directly** order. There is no Stripe, PayPal, or card checkout. William reviews the order on the shop desk, downloads the painted 3MF, and prints it. The shop desk keeps the Bambu printer and bed size.

The painter, quote, and shop desk come from the original shop. See `NOTICE.md` for attribution, including the Bambu measured-mix table under AGPL-3.0.

## Run locally

```bash
npm install
cp .env.example .env.local
# set ADMIN_PASSWORD to 8 or more characters
npm run dev
```

Open http://127.0.0.1:3000 unless you pass a port: `npx next dev -p 47231`.

```bash
npm test
npm run build
```

## What William has to set

| Need | Where |
| --- | --- |
| Shop-desk password | `ADMIN_PASSWORD` (8+ characters). On Grok Build Apps, set this in app secrets. |
| Real prices | Shop desk → Prices. Seed rates are placeholders. |
| Print bed | Shop desk → Prices. The active printer is the 256 mm cube. |
| Catalog models | Shop desk → Catalog. The coin and star are examples. |

The customer pages are public. `/admin` stays behind `ADMIN_PASSWORD`.

## Storage

Orders, uploads, painted drafts, and 3MF files live in Postgres when `DATABASE_URL` is set. Locally, the app uses PGlite. On Grok Build Apps, local disk is wiped when the server restarts, so this copy declares a Postgres database in `cursor-app.json`.

## Direct-pay orders

Checkout collects name, phone or email, notes, and an optional payment-method note (Cash, Venmo, Cash App, or a custom note). Submitting saves the order on the shop desk immediately. William can download the painted 3MF from the order card.

## Tests

`npm test` covers paint codes, mesh volume, quoting, 3MF round-trip, Bambu-only printers, the CMYKW rack, the direct-pay customer form, and a scan that the shop stays on the Bambu system only.

An end-to-end direct-pay run is `npx tsx scripts/e2e-direct-pay.ts http://127.0.0.1:PORT` while the app is running with `ADMIN_PASSWORD` set.
