# Karibu Stay — assisted commercial launch

Decision date: 15 October 2026. Launch scope: core PMS with assisted setup; no instant account activation, subscription charge, real OTA activation or card processing.

## Market evidence and pricing decision

Primary sources checked 15 October:
- [Sirvoy pricing](https://sirvoy.com/pricing/): a room-count calculator, tiered plans, commission-free positioning and a 14-day trial. Displayed amounts vary with room count/currency; its entry amounts are not comparable to a 15-room quote.
- [Little Hotelier pricing](https://www.littlehotelier.com/pricing/): property-sized packaging across calendar, booking and distribution tools. Its setup guide also describes a base fee plus booking-value percentage; do not treat that as a verified quote for our market.
- [Cloudbeds pricing](https://www.cloudbeds.com/pricing/): consultative pricing and a demonstration request rather than one universal fixed price.

Our decision is a launch hypothesis informed by those packaging patterns, not a claim of market-average prices or validated willingness to pay:

| Plan | Monthly TZS | Scope |
| --- | ---: | --- |
| Essential | 99,000 | One property, 1–15 rooms |
| Growth | 249,000 | One property, 16–50 rooms; smaller hotels may also select it |
| Collection | Written quote | 51+ rooms or more than one property |

Core reservations, rates, housekeeping, maintenance, tasks, external payment records, folios, reports and bilingual staff roles are included at both fixed tiers. A verified hotel's booking-request page and guided setup are included. These are capacity-based packages; no claim that every menu is paywall-enforced. Ordinary setup covers configuration and one guided team walkthrough. Complex imports, custom development, domain costs, provider fees and bespoke support are quoted separately. Do not advertise campaigns, guaranteed SEO rankings, consolidated group reporting or a 24/7 SLA as delivered.

Prices exclude applicable taxes. No Karibu Stay booking commission. Monthly invoicing only after written scope/quote acceptance and activation; no automatic renewals, annual prepayment or checkout at launch. USD/GBP commercial billing requires an explicit quote, separate from guest-transaction currency. Confirm local invoicing/tax obligations before issuing a real client invoice.

Review after 3–5 pilots using support hours, acquisition effort, retention, room count and actual provider costs. Do not lock a five-hotel portfolio to the old speculative TZS549,000 price.

## Request-to-client process

1. Public website Pricing → Request setup → hotel details → contact → review/consent.
2. Request persists privately in `setup_requests`; it does not create an organization, invite someone, email the requester or grant access. Return the request reference. Idempotent retries reuse that record. Business contact data is excluded from default queue listing; no public read endpoint.
3. Operator checks the private queue each business day. Use Railway's existing server access: `node src/setup-inbox.js list`. Use `show <id>` only when contact details are needed, and `status <id> contacted|qualified|closed` to record progress. Do not paste client contact details into public tickets or logs.
4. Verify the operator's authority, room inventory, legal business, data/retention arrangements, domain, currency/time zone and agreed commercial scope. Send messages/invitations only when authorized. Do not accept unsupported countries as activated: accounting still uses TZS and the schema currently supports Mainland/Zanzibar jurisdiction.
5. Confirm the owner's identity in Clerk **production**. Provision a new organization through `db:bootstrap` with its verified subject. The new script refuses name-based tenant reuse. For a second property in the same group, supply `BOOTSTRAP_ORGANIZATION_ID` and an existing active organization owner. A failed/ambiguous attempt must be inspected before retrying.
6. Configure rooms/rates/staff with property-scoped roles; verify cross-client denial and owner/staff flows. Public hotel service currently selects one configured property: use an explicitly configured service per first client or implement audited domain routing before scaling. Never change The Quiet Stay's configuration to impersonate a real hotel.
7. Agree a written quote and activation checklist, then invoice manually. This release does not implement subscription collection, entitlements or automatic suspension. Keep access decisions under operator review; never interrupt a hotel's in-house stays because a prototype billing job fired.
8. Only activate Channex/live merchant channels after certification, authorizations, mappings and provider-specific checks. Integrations remain separately priced, disabled until approved.

## Privacy and operations

Request form asks only business contact, property name/location/counts, plan and locale, plus contact consent. No guest records, identity documents or card details. Honeypot, strict Origin/JSON proxy, body cap, private server token, per-email/global rate caps and retry keys protect intake. The active request table automatically expires entries after 90 days; an hourly job cleans up expired entries. Backup retention remains governed by the existing backup policy. `setup-inbox.js purge` is also available. No automated email is sent and no marketing subscription is created.

The private queue is CLI-operated for this assisted launch. A dedicated platform-admin onboarding console, secure self-service signup, enforceable subscriptions, multi-hotel public routing and consolidated portfolio reporting are future work, not silently completed by this release.

## Remaining real-hotel gates

Controlled domain and production Clerk; signed-in rehearsal against that production identity instance; a decision on the Pro-only native volume-snapshot layer; independent failure alerts; approved property/data arrangements. The clean logical restore drill and PITR are active. Provider approval for OTA/payments is independent.
