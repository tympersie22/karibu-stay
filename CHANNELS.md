# Channel management

The Channels workspace brings current inventory, selling restrictions, room/rate mapping, booked-revenue reports, CSV exports and an append-only activity history into the hosted staff app. It uses the existing EN/SW copy, display-currency formatter, dialogs, warm neutral palette and reduced-motion support.

## Implemented boundary

- Owners/managers only; all data and mutations are scoped to a property.
- Inventory counts active reservations by occupied date; checkout frees the night. Blocked rooms and unresolved maintenance reduce sellable inventory.
- Restrictions include stop-sell, arrival/departure closures and minimum/maximum length of stay. They apply to rate-plan quotes and public booking requests. Existing reservations are not changed, and a desk reservation without a rate plan remains a deliberate manual operation.
- Channex catalog verification is read-only. The adapter uses fixed provider endpoints, times out, rejects redirects, paginates, checks the returned property identity, and sanitizes errors.
- Room/rate mappings are checked for duplicate remote units, hotel ownership, consistent room type and compatible currency. Changing the provider property resets verification and mappings.
- Reports use stay dates within the selected range. Revenue is booked room revenue before commission/taxes, not net profit or payment settlement. Capacity uses current room inventory.
- CSV imports remain available as an explicit manual workflow. No channel is displayed as live solely because credentials or mappings exist.

## Server configuration

Set `CHANNEX_BINDINGS_JSON` only on the API server. It maps the local property UUID to an object with `apiKey`, `propertyId` (the remote UUID), and `environment` (`staging` or `production`). The key must be scoped to the authorized property in Channex. The API accepts it only when all three binding identities match the saved connection. Never use an `EXPO_PUBLIC_` variable, commit a key, or paste a key into the staff browser.

Deploy migration `008_channels.sql` before the new web build. It adds tables without changing existing records. Roll back the application image if needed; keep the additive schema and audit history. Verify `/ready`, sign-in, property access and a channel inventory request after rollback.

## Remaining integration work

This release does **not** send availability/rates to OTAs, ingest reservation revisions, process payments, send guest messages, or provide certified two-way synchronization. `live_sync_enabled` remains false.

Before activation, implement and validate:

1. Durable, coalesced ARI delivery from actual PMS changes, with bounded retries, operator-visible failures and full reconciliation; authoritative inventory must win over stale queued updates. Channex currently requires a 500-day full-sync recovery flow and a 20 ARI requests/minute limit.
2. Revision intake persisted before acknowledgement; idempotent creates/modifications/cancellations, multi-room stays, unallocated/overbooked bookings, mapping exceptions and a backup poll. Never store card guarantees in ordinary tables or logs.
3. Verified webhook authentication, replay protection, provider booking tests and outage/recovery tests.
4. Channex self-certification, live screenshare review and production account approval; authorized Booking.com/Airbnb listings and channel mappings. Public Booking.com test properties use GBP/EUR/USD/JPY, so the present TZS-only selling-rate mapping needs an explicit currency conversion/snapshot policy before those tests. Channex Airbnb staging connects to real host listings; never create a fictional Airbnb listing for The Quiet Stay.
5. Messaging and payment-provider access, channel-specific capabilities, commission/settlement reconciliation and consent-aware communication flows.

The Quiet Stay is a fictional reference hotel. Its Channex staging property and synthetic inventory are separate from real OTA listings. No live channel subscriptions were purchased for this work.

## Validation

Pure tests cover date boundaries, sellable inventory, selling rules, credential binding, sanitized provider failures, pagination and honest readiness. Hosted PostgreSQL integration tests cover access roles, cross-property isolation, mapping validation/reset, quote enforcement, inventory checkout boundaries, and reporting range totals. Use the hosted signed-in staff application to verify the user flows; do not treat test fixtures as proof of live channel synchronization.

References: [Channex PMS integration](https://docs.channex.io/guides/pms-integration-guide), [API reference](https://docs.channex.io/api-v.1-documentation/api-reference), [certification](https://docs.channex.io/api-v.1-documentation/pms-certification-tests), [Booking.com connectivity](https://developers.booking.com/connectivity/docs).
