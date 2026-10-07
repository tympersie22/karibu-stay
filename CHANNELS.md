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

The initial mapping-only release did not synchronize. The engine described below now sends updates to Channex staging and ingests booking revisions. `live_sync_enabled` is true only for an enabled, certified production binding; staging synchronization is reported separately. Booking.com/Airbnb production activation is still pending.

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

## Synchronization engine (October 2026)

The `channel-sync` service runs inside the API process when `CHANNEL_WORKER_ENABLED=true`; it does not add another Railway service. A PostgreSQL advisory lock permits one dispatcher across API replicas. Database triggers place reservation, room, maintenance, rate and selling-rule changes into a transactional outbox. Queued ranges coalesce; ARI dispatches are separated by at least four seconds per property. Initial/daily refreshes cover 500 days in one availability request and one restrictions request. A provider HTTP 200 with warnings is treated as a partial rejection, not success. Channex task IDs are retained in delivery history.

Transient errors back off (30 seconds through one hour, eight attempts), with failed deliveries available for explicit retry. Restart recovery requeues idempotent work. Message delivery with an ambiguous outcome is held for review instead of resent. Rebuilding ARI from current hotel state prevents an older retried payload from overwriting newer inventory.

Booking webhooks use a long property-bound shared secret in `X-Channex-Webhook-Secret` (Channex currently does not sign payloads). The callback compares secrets in constant time, validates the remote property and deduplicates event fingerprints. It durably queues work before returning 200. A 15-minute feed check recovers missed signals. Booking revisions use a strict allowlist that excludes card guarantees and arbitrary provider metadata. They commit before acknowledgement. Duplicate and older revisions cannot recreate stays.

New and modified unpaid, unoccupied bookings allocate mapped physical rooms in one transaction. Replacements preserve immutable night and accounting history and reverse superseded room charges. Conflicts, unmapped rooms/rates, non-TZS booking prices, mismatched totals, and occupied/financially active stays enter the Incoming stays review list. All channel sales close conservatively while any booking needs attention. Cancellations release eligible rooms but retain the folio for cancellation-fee/refund review; an OTA-collected marker never becomes a recorded payment.

Guest conversations are fetched from Channex after the Messages app is installed and `messagesEnabled:true` is set for the property binding. Sending requires an explicit staff action and a local idempotency key. No automatic guest messaging is configured. Attachments remain in Channex; this version imports text and an attachment notice.

### Server-only configuration

Add to the existing, exact-property `CHANNEX_BINDINGS_JSON` binding:

- `webhookSecret`: at least 32 random characters, unique to this environment/property.
- `messagesEnabled`: true only after Messages is installed for that property.
- `certified`: true only after Channex grants production certification; the browser cannot change this flag.
- `paymentsEnabled` and `paymentProviderId`: only after an approved merchant account and Channex Payments configuration have been verified. Never place any of these in EXPO_PUBLIC variables.

Set `CHANNEX_CALLBACK_ORIGIN` to the API HTTPS origin. Use **Channels → Sync & inbox → Register webhook**, then enable the reference-property synchronization. Production bindings require certification; staging bindings require a reference property. Pause before changing mappings. A connection with booking history cannot be repointed to another remote hotel.

### Payments

The server supports Channex card charges and refunds for mapped single-room bookings through an approved hotel merchant provider. Card details stay with Channex. Each operation is persisted before submission; repeated browser requests replay its result. A confirmed provider transaction creates exactly one ledger entry. Refunds preserve the original payment currency and exchange rate and are capped by confirmed refunds already in the ledger. Unknown outcomes block another payment on the affected stay until reconciliation. There is deliberately no automatic retry for an ambiguous charge/refund.

An approved provider is still required. The staging test property currently has no merchant connection, so live charge/refund controls remain disabled. Multi-room payment allocation, non-TZS OTA booking conversion, attachment transfer, and resolution of ambiguous merchant results need a dedicated follow-up flow; these cases are visible rather than silently processed.

### Deployment / rollback

Migrations 009 and 010 are additive. Deploy through hosted CI after PostgreSQL integration tests pass. Enable the worker only on the API server. For rollback, pause synchronization or set `CHANNEL_WORKER_ENABLED=false` before reverting the API deployment. Keep the additive tables and immutable financial history; never delete migrations from an environment where their hashes are recorded. Pending idempotent deliveries resume after the next verified deployment. Review any interrupted message/payment with its provider before resending.

### Certification evidence

Evidence must come from the actual hotel controls, not a synthetic certification-only sender: modify inventory/rates, capture accepted Channex task IDs, create/modify/cancel a provider booking, and show revision storage/acknowledgement and resulting PMS stays. Hosted tests additionally cover duplicate/out-of-order revisions, rollback, conflicts, forged/cross-property webhooks, throttling and merchant idempotency. Channex still requires its own certification review and production credentials; an accepted staging ARI request is not proof of Booking.com/Airbnb activation.
