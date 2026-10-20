# Karibu Stay client onboarding

Use this checklist for every property. One completed checklist belongs to one verified hotel group and must identify the operator who approved activation. The Quiet Stay remains a fictional reference property and must never be converted into a real tenant.

## 1. Qualify the property

- Record the setup-request reference, selected plan, property count and room count.
- Confirm the hotel's legal name, trading name, physical location, country, time zone and booking contact.
- Confirm who is authorized to accept the service, add staff and approve handling guest data.
- Record the written quote, included setup work, taxes, provider charges and activation date. Karibu Stay does not charge automatically at launch.
- Confirm the hotel's default operating currency and every transaction currency it intends to accept. Agree how exchange rates and invoice currency will be controlled.

## 2. Approve data and operational boundaries

- Document the hotel's privacy contact, retention rules and approved hosting/data-transfer arrangement.
- Confirm whether identity documents, card details or fiscal records will be stored. Do not enable unsupported collection.
- Confirm local invoice, receipt and tax requirements. Karibu commercial documents are not official fiscal receipts until an approved fiscal provider is connected.
- Name the hotel staff responsible for reservation, finance, housekeeping, maintenance and incident decisions.
- Record recovery contacts and the accepted recovery point and recovery time targets.

## 3. Create an isolated tenant

- Use the production Clerk instance and a verified owner identity. Require MFA for owners and managers.
- Run `db:bootstrap` with a new organization and property. Never match or reuse a tenant by name.
- For an additional property in an existing group, provide the exact organization ID and verify an active organization owner first.
- Set the property's locale, time zone, jurisdiction and accounting currency.
- Add the real room inventory, room types, occupancy rules, taxes, cancellation policy and rate plans from approved source material.
- Create property-scoped staff invitations with the least role each person needs. Verify revoked and wrong-property access is denied.

## 4. Verify hotel operations

- Owner signs in and sees only the correct organization and properties.
- Front desk creates, edits and cancels a reservation; check-in and checkout update room state correctly.
- Housekeeping and maintenance staff see assigned work and can update only allowed fields.
- Finance records a payment and refund in each approved currency, reconciles a batch and produces a correctly labelled invoice/folio.
- Reports match the underlying reservations, folios, currencies and dates.
- Public booking requests reach only the intended property and do not create a confirmed reservation without staff action.
- English and Kiswahili flows work on desktop and phone, including keyboard navigation and readable narrow layouts.

## 5. Activate external channels deliberately

- Obtain the property's written authorization and provider credentials through the provider's secure flow.
- Map every room type and rate plan in Channex staging; test availability, rates and restrictions in both directions.
- Test booking creation, modification, cancellation, duplicate webhooks, retries and reconciliation with synthetic bookings.
- Complete Channex and channel certification before enabling Booking.com, Airbnb or another live OTA.
- Approve any merchant/payment capability separately. Never turn on live charging from a staging credential.

## 6. Production acceptance

- Verify the production domain, TLS, Clerk production issuer and redirect URLs.
- Confirm `/ready`, public-site health, staff sign-in and a read-only workspace request after deployment.
- Confirm the latest backup run completed its clean restore verification and upload. Record the run ID and duration.
- Record the current deployed commit and the previous known-good deployment for rollback.
- Conduct an owner walkthrough using the hotel's configuration and synthetic guest/payment data.
- Obtain a signed activation decision before entering real guest records or publishing a real booking page.

## 7. First-week care

- Review failed sign-ins, invitation status, channel jobs, webhook failures, reconciliation gaps and backup runs each day.
- Compare the first real reservations with the source channel and the hotel's expected taxes/rates.
- Keep an incident log and resolve mapping or policy errors before adding more properties.
- Review support effort and plan fit after the first month; change commercial terms only through a written quote.
