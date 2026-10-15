# Karibu Stay

A bilingual hotel management workspace for hotel teams, with a Zanzibar reference property. The interface is English/Kiswahili, with a quiet, Stoic-inspired visual hierarchy. The repository contains three deliberately separate surfaces:

- `src/live/`: authenticated Expo staff app for web and native, backed by Clerk and the property-scoped API.
- `services/api/`: PostgreSQL API for hotel operations, migrations, roles and audit records.
- `services/public-web/`: server-rendered hotel pages and a guest booking-request flow, separate from staff authentication.

**Current state, 15 October 2026:** The staff workspace, API/database and fictional reference hotel are hosted on Railway. The official website is on Cloudflare Pages, with a Workers alternate address. The Quiet Stay uses synthetic records only. Channex staging synchronization is implemented and verified; live OTA connections, merchant payments and a dedicated Clerk production instance are not activated. See [client walkthrough](CLIENT-WALKTHROUGH.md), [channel evidence](CHANNELS-VERIFICATION.md) and [infrastructure](INFRASTRUCTURE.md).

## What the live candidate now does

Staff with property-scoped roles can manage rooms, reservations, check-in/out, housekeeping, folios and external payment records. The web workspace adds rate plans and calendar overrides, quote previews with per-night snapshots, manager rate adjustments, cancellation and external refund records, a maintenance board, exact-reference settlement reconciliation, manual normalized OTA CSV imports, operational reports, accounting CSV exports and immutable statement/pro-forma snapshots. Rate changes do not rewrite existing bookings. PostgreSQL prevents overlapping live room reservations; API integration tests exercise property isolation and key financial cases.

The public service renders crawlable English and Kiswahili hotel pages with canonical and alternate language links, Hotel structured data, an XML sitemap and a robots policy that suppresses unpublished sites. Guests can check current availability and submit a **request to book**. A request does not hold a room; staff must confirm it, at which point the API rechecks price and availability. No payment is taken. The Quiet Stay reference inquiry flow is enabled on the hosted system, visibly fictional and excluded from indexing. Real hotel publication requires authorized configuration.

Commercial statements and accounting exports are **not** tax invoices or fiscal receipts. External payment/refund records support TZS, USD and GBP with stored conversion rates into the TZS ledger. Channex merchant charge/refund code remains disabled pending provider setup. CSV import remains available alongside Channex staging booking intake and queued inventory/rate updates; neither implies certified live OTA activation. Official fiscal integration requires an approved Mainland TRA or Zanzibar ZRA path, operator credentials and property-specific tax rules. See [fiscal integration boundary](FISCAL-INTEGRATION.md).

## Run and verify

Root Expo app (SDK 57):

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

API and public-service runtime tests run in GitHub Actions against a disposable PostgreSQL database. Use hosted environments for runtime verification; do not start local demo servers or databases for this project. `npm run check --prefix services/api` and static checks can run in the checkout.

For a public-site preview, set `API_URL` to a development API, `PUBLIC_SITE_SLUG` to a **published synthetic test property**, `PUBLIC_ORIGIN` to the preview origin, and `PUBLIC_BOOKING_PROXY_TOKEN` to the same server-only value used by the API. Set `PUBLIC_INQUIRIES_ENABLED=true` and `PUBLIC_SITE_PUBLISHING_ENABLED=true` only in an approved synthetic test environment. The site serves `/en`, `/sw`, `/sitemap.xml`, `/robots.txt` and same-origin booking endpoints. Never expose the proxy token to the browser.

The root app also retains a fictional local demo for design review. It uses Zustand/AsyncStorage and must not store real guest, payment or fiscal data. `EXPO_PUBLIC_APP_MODE=production` shows the setup gate unless both the Clerk publishable key and API URL are configured. Real-hotel activation remains gated; the hosted reference workspace is operational.

## Design and research

The installed Appllama usage and app-design skills were applied to Airbnb, Roame, Wanderlog and Stoic references; observations are in [APPLLAMA-RESEARCH.md](APPLLAMA-RESEARCH.md). The UI uses original restrained typography, spacing and illustration rather than copied screens or artwork. The existing native smoke flow and video are in `e2e/maestro/` and `native-motion/`.
