# Channex hosted verification — 7 October 2026

Scope: Railway production API and staff workspace connected to Channex **staging**, using only The Quiet Stay fictional reference property. This is integration evidence, not Channex certification or evidence of live OTA listings.

## Verified through the deployed system

- Initial 500-day availability accepted: task `2322681c-5fd5-4a93-be40-e5721e46bcb0`.
- Initial 500-day rates/restrictions accepted: task `f878f4ca-8974-4474-bbe6-64c61bf491ab`.
- Scoped, shared-secret webhook registered; provider events reached the Railway endpoint.
- Provider-created synthetic booking `b08ca523-d54d-4081-ba16-79ccf5d7c916` (`OFL-KS-INTEGRATION-1791313765595`) imported into room 104, 20–22 November 2026, TZS 500,000.
- Provider modification changed the total to TZS 510,000, replacing the unoccupied stay while preserving original financial history.
- Provider cancellation persisted. All **three revisions were acknowledged**, with **zero active linked stays**. Cancellation fees/folio remain explicitly marked for review rather than silently erasing charges.
- Channex readback confirmed Standard Double availability returned to **5** for both occupied dates after cancellation; Garden Twin 3 and Courtyard Suite 4.
- Editing Standard Double flexible in the actual PMS rate screen delivered TZS 251,000 to Channex. Restored TZS 250,000 through the same screen, confirmed in Channex GET restrictions. Restore receipt: `dfe7c5ae-8d53-4487-b9be-5576eedb9cab`.
- Incoming-stay search, cancellation filter and expandable detail showed the synthetic guest, final amount and room-release notice.
- No real guest was contacted, no real OTA listing was created, and no charge or refund was executed.

## Automated checks

Initial release PR #10 passed hosted CI: 38 API tests, 24 app tests, 7 public-site tests, migrations, typecheck, lint and web build. The follow-up adds a regression assertion that normal booking changes publish affected nights rather than the full horizon. A full close/reopen still occurs when the property-wide booking review hold changes.

## Remaining activation work

1. Complete Channex certification scenarios and provider screenshare review. The current reference configuration has three room types/three TZS plans; the standard certification fixture uses two room types/four USD plans. Disclose this difference and the current TZS-only automatic booking accounting; agree supported scope before production activation.
2. Obtain authorized real hotel channel accounts/listings and production Channex credentials. Map and verify each channel with that hotel's authority.
3. Run actual channel conversation intake/reply tests with an authorized test recipient. The provider Messages application is installed; local durable messaging, retry and ambiguous-delivery handling are covered by CI, but no external guest conversation was sent.
4. Choose and activate an approved merchant connection. Charge/refund code and ledger safeguards are implemented and tested with simulated provider outcomes in hosted CI; real payments are disabled. Uncertain outcomes require provider reconciliation before further collection. Automated reconciliation of ambiguous outcomes, multi-room payment allocation, OTA payout settlement and direct-booking checkout remain separate work.
5. Unsupported booking currency/tax/extra combinations and revisions involving occupied or financially active stays require review. They must not be represented as universally automated imports.

No certification form or provider outreach has been submitted.

References: [Channex certification](https://docs.channex.io/api-v.1-documentation/pms-certification-tests), [ARI API](https://docs.channex.io/api-v.1-documentation/ari), [implementation and rollback](CHANNELS.md).
