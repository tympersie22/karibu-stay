# Karibu Stay

A bilingual hotel management system for Tanzania Mainland and Zanzibar. The interface is English/Kiswahili, with a quiet, Stoic-inspired visual hierarchy. The repository contains three deliberately separate surfaces:

- `src/live/`: authenticated Expo staff app for web and native, backed by Clerk and the property-scoped API.
- `services/api/`: PostgreSQL API for hotel operations, migrations, roles and audit records.
- `services/public-web/`: server-rendered hotel pages and a guest booking-request flow, separate from staff authentication.

**Launch state, 1 October 2026:** These are build candidates on a draft PR branch. Development and staging API infrastructure exists, but a full signed-in staff flow has not been exercised because the development Clerk invitation is still pending. The production Railway URL continues to show a safe setup gate. No real hotel or guest data is authorized. See [production readiness](../karibu-production-readiness.md) and [infrastructure](INFRASTRUCTURE.md).

## What the live candidate now does

Staff with property-scoped roles can manage rooms, reservations, check-in/out, housekeeping, folios and external payment records. The web workspace adds rate plans and calendar overrides, quote previews with per-night snapshots, manager rate adjustments, cancellation and external refund records, a maintenance board, exact-reference settlement reconciliation, manual normalized OTA CSV imports, operational reports, accounting CSV exports and immutable statement/pro-forma snapshots. Rate changes do not rewrite existing bookings. PostgreSQL prevents overlapping live room reservations; API integration tests exercise property isolation and key financial cases.

The public service renders crawlable English and Kiswahili hotel pages with canonical and alternate language links, Hotel structured data, an XML sitemap and a robots policy that suppresses unpublished sites. Guests can check current availability and submit a **request to book**. A request does not hold a room; staff must confirm it, at which point the API rechecks price and availability. No payment is taken. Public publication, inquiry submission and the server-to-server booking token are all disabled or absent by default in deployed environments.

Commercial statements and accounting exports are **not** tax invoices or fiscal receipts. Payments and refunds are records of money handled outside Karibu; the app does not transfer funds. OTA import is reviewed CSV intake, not live channel synchronization. Official fiscal integration requires an approved Mainland TRA or Zanzibar ZRA path, operator credentials and property-specific tax rules. See [fiscal integration boundary](FISCAL-INTEGRATION.md).

## Run and verify

Root Expo app (SDK 57):

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

API integration tests require a disposable PostgreSQL database whose name begins `karibu_ops_test_`:

```sh
cd services/api
npm ci
DATABASE_URL=postgresql://localhost/karibu_ops_test_local npm run db:migrate
DATABASE_URL=postgresql://localhost/karibu_ops_test_local npm run test:integration
```

Public service checks:

```sh
cd services/public-web
npm run check
npm test
```

For a public-site preview, set `API_URL` to a development API, `PUBLIC_SITE_SLUG` to a **published synthetic test property**, `PUBLIC_ORIGIN` to the preview origin, and `PUBLIC_BOOKING_PROXY_TOKEN` to the same server-only value used by the API. Set `PUBLIC_INQUIRIES_ENABLED=true` and `PUBLIC_SITE_PUBLISHING_ENABLED=true` only in an approved synthetic test environment. The site serves `/en`, `/sw`, `/sitemap.xml`, `/robots.txt` and same-origin booking endpoints. Never expose the proxy token to the browser.

The root app also retains a fictional local demo for design review. It uses Zustand/AsyncStorage and must not store real guest, payment or fiscal data. `EXPO_PUBLIC_APP_MODE=production` shows the setup gate unless both the Clerk publishable key and API URL are configured. Production remains gated.

## Design and research

The installed Appllama usage and app-design skills were applied to Airbnb, Roame, Wanderlog and Stoic references; observations are in [APPLLAMA-RESEARCH.md](APPLLAMA-RESEARCH.md). The UI uses original restrained typography, spacing and illustration rather than copied screens or artwork. The existing native smoke flow and video are in `e2e/maestro/` and `native-motion/`.
