# Fiscal integration boundary

**State, 1 October 2026:** Karibu records immutable folio events, external refunds, settlement matches, commercial statements/pro formas and a bounded accounting CSV export. It deliberately issues **no official fiscal receipt or tax invoice**, calculates no VAT/levy, and makes no claim of TRA or ZRA approval. The database stores each property's jurisdiction, but that field alone is not a tax determination.

The [Tanzania Revenue Authority EFD Receipt API](https://virtual.tra.go.tz/efdmsRctApi/) publicly identifies an interface for processing receipts issued by a taxpayer system. The [Zanzibar Revenue Authority VFMS overview](https://website.zanrevenue.org/ova_doc/virtual-fiscal-management-system-vfms/) describes its receipt system. ZRA's current [resources list](https://www.zanrevenue.org/resources/list) includes 2026 VFMS amendments, hotel/OTA compliance guidelines and a notice titled mandatory registration and PMS integration. These sources establish that a generic Karibu PDF or CSV must not be presented as an official receipt; they do not provide Karibu with an approved integration, tax rates or credentials.

Before implementing live fiscal issuance for any operator:

1. Obtain the operator's authorized finance lead, registration details, jurisdiction-specific obligations and written approval of the intended flow. Confirm the relevant TRA or ZRA integration route, certification/vendor path, test environment and receipt-numbering rules with the authority or an approved provider.
2. Model property-specific taxable items, exemptions, currency handling, taxes/levies and event timing from that approved configuration. Do not derive rates from a language toggle or a generic Mainland/Zanzibar switch.
3. Add a server-only fiscal adapter that sends signed, idempotent submissions; records request/response hashes, authority IDs, verification URLs, retries and failures; and never marks a document issued before authority acknowledgement. Store credentials only in the production server secret store.
4. Test payment, partial refund, cancellation, void/correction, duplicate callback, outage/retry and reconciliation scenarios against the approved sandbox. Reconcile issued receipts with folio entries and external settlement records, then obtain operator and adviser sign-off.
5. Render an official receipt only from the acknowledged authority payload. Keep the current commercial statement and pro forma clearly labeled when no acknowledged fiscal record exists.

This release also needs an operator-specific privacy and hosting review. The [Tanzania PDPC registration service](https://pdpc.go.tz/services/registration/) states that controllers/processors register, and its [cross-border transfer service](https://pdpc.go.tz/services/cross-border-data-transfer-permit/) describes permit applications. Current Railway API/database placement in US West and files in Amsterdam are provisional for synthetic data only.
