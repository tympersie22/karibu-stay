-- Additive migration: legacy TZS entries and immutable snapshots remain unchanged.
ALTER TABLE folio_entries
  ADD COLUMN settlement_currency text NOT NULL DEFAULT 'TZS',
  ADD COLUMN original_amount numeric(20,2),
  ADD COLUMN tzs_per_unit numeric(18,6) NOT NULL DEFAULT 1;
ALTER TABLE folio_entries ADD CONSTRAINT folio_currency_supported
  CHECK (settlement_currency IN ('TZS','USD','GBP'));
ALTER TABLE folio_entries ADD CONSTRAINT folio_currency_rate
  CHECK (tzs_per_unit > 0 AND tzs_per_unit <= 1000000000 AND
    (settlement_currency <> 'TZS' OR tzs_per_unit = 1));
ALTER TABLE folio_entries ADD CONSTRAINT folio_original_amount_limit
  CHECK (original_amount IS NULL OR ABS(original_amount) <= 100000000000);
ALTER TABLE folio_entries ADD CONSTRAINT folio_currency_amount
  CHECK ((settlement_currency = 'TZS' AND (original_amount IS NULL OR original_amount = amount_tzs)) OR
    (settlement_currency <> 'TZS' AND kind IN ('payment','refund') AND original_amount IS NOT NULL AND
      ((kind = 'payment' AND original_amount < 0) OR (kind = 'refund' AND original_amount > 0))));
ALTER TABLE commercial_documents DROP CONSTRAINT commercial_documents_kind_check;
ALTER TABLE commercial_documents ADD CONSTRAINT commercial_documents_kind_check
  CHECK (kind IN ('statement','pro_forma','invoice'));
ALTER TABLE commercial_documents ADD COLUMN request_key uuid;
CREATE UNIQUE INDEX commercial_document_request_key ON commercial_documents(property_id, request_key)
  WHERE request_key IS NOT NULL;
ALTER TABLE reconciliation_lines
  ADD COLUMN settlement_currency text NOT NULL DEFAULT 'TZS',
  ADD COLUMN original_amount numeric(20,2);
ALTER TABLE reconciliation_lines ADD CONSTRAINT reconciliation_currency_supported
  CHECK (settlement_currency IN ('TZS','USD','GBP'));
-- Guard the original currency even if an older application version attempts a refund.
CREATE FUNCTION validate_refund_currency() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  payment folio_entries%ROWTYPE;
  refund folio_entries%ROWTYPE;
  prior_original numeric;
  prior_tzs numeric;
BEGIN
  SELECT * INTO payment FROM folio_entries WHERE id=NEW.payment_entry_id FOR UPDATE;
  SELECT * INTO refund FROM folio_entries WHERE id=NEW.refund_entry_id;
  IF payment.id IS NULL OR refund.id IS NULL OR payment.kind <> 'payment' OR refund.kind <> 'refund'
    OR payment.property_id <> NEW.property_id OR refund.property_id <> NEW.property_id
    OR payment.reservation_id <> refund.reservation_id
    OR payment.settlement_currency <> refund.settlement_currency
    OR payment.tzs_per_unit <> refund.tzs_per_unit THEN
    RAISE EXCEPTION 'refund must retain original payment currency and rate' USING ERRCODE='23514';
  END IF;
  SELECT COALESCE(SUM(COALESCE(f.original_amount,f.amount_tzs::numeric)),0),COALESCE(SUM(f.amount_tzs),0)
    INTO prior_original,prior_tzs FROM refund_records rr JOIN folio_entries f ON f.id=rr.refund_entry_id
    WHERE rr.payment_entry_id=NEW.payment_entry_id;
  IF prior_original + COALESCE(refund.original_amount,refund.amount_tzs::numeric) > -COALESCE(payment.original_amount,payment.amount_tzs::numeric)
    OR prior_tzs + refund.amount_tzs > -payment.amount_tzs THEN
    RAISE EXCEPTION 'refund exceeds original payment' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER refund_currency_guard BEFORE INSERT ON refund_records
  FOR EACH ROW EXECUTE FUNCTION validate_refund_currency();
