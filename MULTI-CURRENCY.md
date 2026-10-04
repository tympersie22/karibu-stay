# Multi-currency payments and commercial documents

Supported currencies are TZS, USD and GBP. TZS remains the base ledger currency. USD/GBP records keep the original amount and the agreed TZS-per-unit rate alongside their booked TZS value.

## Owner display

The workspace display selector changes dashboard, room/rate, folio, maintenance and report totals. USD and GBP rates are configured independently, with a saved timestamp. These personal preferences are saved per Clerk account on the current browser and do not fetch market rates automatically. Changing them never rewrites payments or issued documents.

## Payments and refunds

Finance-authorized staff choose payment currency, enter the amount actually received and confirm its agreed exchange rate. This records payments handled outside Karibu Stay; it does not charge cards or wallets. Original-currency amounts and booked rates remain visible in the folio.

Amounts use at most two decimal places for USD/GBP and whole shillings for TZS. Rates use at most six decimal places. Decimal values are parsed to scaled integers and conversion rounds to whole TZS; financial arithmetic does not use binary floating-point. Payment retries use an idempotency key bound to currency, original amount, rate, method, reference and reservation.

Refunds retain the original payment currency and rate. The server caps them in both original currency and TZS. Partial refunds allocate the payment's original booked TZS value cumulatively; a complete refund reverses it exactly. A database trigger guards this linkage, including against older application versions. Concurrent refund attempts lock the reservation and original payment.

Reconciliation CSVs accept the existing TZS columns (`reference,method,amount_tzs`) or USD/GBP columns (`reference,method,currency,amount,tzs_per_unit`). Positive amounts are receipts and negative amounts are refunds. Matching requires the original currency, original amount, method and reference; a matched line retains the payment's booked TZS equivalent. Accounting exports include both the base amount and original-currency metadata. Reports show original-currency receipt/refund totals alongside their base-accounting totals.

## Documents

Staff choose a currency and rate when issuing a commercial invoice, statement or pro forma. The server saves converted line amounts, currency, rate, base balance and converted balance in an immutable snapshot. An explicit currency-rounding line makes printed lines add up to the converted base balance when needed. Reissuing a request with the same idempotency key returns the same document even after later payments; changing its parameters with that key is rejected.

These documents remain commercial records. The existing official fiscal-provider integration boundary is unchanged; see FISCAL-INTEGRATION.md.

## Deployment and rollback

Migration 007 is additive and leaves existing TZS entries and document snapshots untouched. It adds settlement metadata, invoice support, document request keys and a refund-currency database guard. The API's `/v1/me` capability response enables foreign payment/document controls only once the new API is available. Legacy TZS requests remain supported.

Deploy through the existing API migration pre-deploy step. Keep migration 007 and its guards in place during a rollback. After foreign records have been written, roll back the web UI independently and retain a currency-aware API or deploy a compatible fix; older APIs do not expose the original-currency metadata. Do not downgrade or rewrite ledger/document records. Existing backup/restore and production authorization controls remain in force.
