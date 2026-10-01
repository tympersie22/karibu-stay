CREATE TABLE rate_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 100),
  room_type text NOT NULL CHECK (length(trim(room_type)) BETWEEN 1 AND 100),
  nightly_rate_tzs bigint NOT NULL CHECK (nightly_rate_tzs > 0),
  min_nights integer NOT NULL DEFAULT 1 CHECK (min_nights BETWEEN 1 AND 30),
  active boolean NOT NULL DEFAULT true,
  public_visible boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, property_id),
  UNIQUE (property_id, name)
);
CREATE INDEX rate_plans_property_idx ON rate_plans (property_id, active, room_type);
CREATE TABLE rate_calendar (
  rate_plan_id uuid NOT NULL REFERENCES rate_plans(id) ON DELETE RESTRICT,
  stay_date date NOT NULL,
  nightly_rate_tzs bigint NOT NULL CHECK (nightly_rate_tzs > 0),
  PRIMARY KEY (rate_plan_id, stay_date)
);
ALTER TABLE reservations ADD COLUMN rate_plan_id uuid;
ALTER TABLE reservations ADD CONSTRAINT reservation_rate_plan_property_fk
  FOREIGN KEY (rate_plan_id, property_id) REFERENCES rate_plans(id, property_id) ON DELETE RESTRICT;
CREATE TABLE reservation_nights (
  reservation_id uuid NOT NULL REFERENCES reservations(id) ON DELETE RESTRICT,
  stay_date date NOT NULL,
  rate_plan_id uuid REFERENCES rate_plans(id) ON DELETE RESTRICT,
  rate_tzs bigint NOT NULL CHECK (rate_tzs > 0),
  PRIMARY KEY (reservation_id, stay_date)
);
ALTER TABLE folio_entries DROP CONSTRAINT folio_entries_kind_check;
ALTER TABLE folio_entries DROP CONSTRAINT folio_entries_check;
ALTER TABLE folio_entries ADD CONSTRAINT folio_entries_kind_check
  CHECK (kind IN ('room_charge', 'extra_charge', 'payment', 'refund', 'adjustment'));
ALTER TABLE folio_entries ADD CONSTRAINT folio_entries_kind_amount_check
  CHECK ((kind = 'payment' AND amount_tzs < 0 AND payment_method IS NOT NULL)
      OR (kind = 'refund' AND amount_tzs > 0 AND payment_method IS NOT NULL)
      OR (kind NOT IN ('payment', 'refund') AND payment_method IS NULL));
CREATE TABLE refund_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  payment_entry_id uuid NOT NULL REFERENCES folio_entries(id) ON DELETE RESTRICT,
  refund_entry_id uuid NOT NULL UNIQUE REFERENCES folio_entries(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 3 AND 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refund_payment_idx ON refund_records (payment_entry_id);
CREATE TABLE maintenance_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL,
  room_id uuid NOT NULL,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 3 AND 120),
  notes text NOT NULL DEFAULT '',
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'urgent')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  opened_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  FOREIGN KEY (room_id, property_id) REFERENCES rooms(id, property_id) ON DELETE RESTRICT
);
CREATE INDEX maintenance_open_idx ON maintenance_tickets (property_id, room_id) WHERE status <> 'resolved';
CREATE TABLE reconciliation_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  provider text NOT NULL CHECK (length(trim(provider)) BETWEEN 2 AND 100),
  request_key uuid NOT NULL,
  created_by_subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (property_id, request_key)
);
CREATE TABLE reconciliation_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES reconciliation_batches(id) ON DELETE RESTRICT,
  external_reference text NOT NULL CHECK (length(trim(external_reference)) BETWEEN 1 AND 100),
  payment_method text NOT NULL CHECK (payment_method IN ('bank_transfer', 'mobile_money', 'card_external')),
  amount_tzs bigint NOT NULL CHECK (amount_tzs <> 0),
  matched_entry_id uuid UNIQUE REFERENCES folio_entries(id) ON DELETE RESTRICT,
  result text NOT NULL CHECK (result IN ('matched', 'unmatched', 'ambiguous', 'already_matched'))
);
CREATE INDEX reconciliation_batch_idx ON reconciliation_lines (batch_id);
CREATE TABLE commercial_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL,
  reservation_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('statement', 'pro_forma')),
  document_number bigint GENERATED ALWAYS AS IDENTITY,
  locale text NOT NULL CHECK (locale IN ('en', 'sw')),
  snapshot jsonb NOT NULL,
  created_by_subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (reservation_id, property_id) REFERENCES reservations(id, property_id) ON DELETE RESTRICT,
  UNIQUE (property_id, document_number)
);
CREATE INDEX commercial_documents_reservation_idx ON commercial_documents (reservation_id, created_at);
CREATE TABLE ota_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL,
  source text NOT NULL CHECK (source IN ('booking_com', 'other')),
  external_id text NOT NULL CHECK (length(trim(external_id)) BETWEEN 1 AND 100),
  reservation_id uuid NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (reservation_id, property_id) REFERENCES reservations(id, property_id) ON DELETE RESTRICT,
  UNIQUE (property_id, source, external_id)
);
CREATE TABLE public_sites (
  property_id uuid PRIMARY KEY REFERENCES properties(id) ON DELETE RESTRICT,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  tagline_en text NOT NULL CHECK (length(trim(tagline_en)) BETWEEN 10 AND 160),
  tagline_sw text NOT NULL CHECK (length(trim(tagline_sw)) BETWEEN 10 AND 160),
  description_en text NOT NULL CHECK (length(trim(description_en)) BETWEEN 20 AND 2000),
  description_sw text NOT NULL CHECK (length(trim(description_sw)) BETWEEN 20 AND 2000),
  contact_email text NOT NULL,
  published boolean NOT NULL DEFAULT false,
  booking_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE booking_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  room_id uuid NOT NULL,
  rate_plan_id uuid,
  arrival date NOT NULL,
  departure date NOT NULL,
  adults integer NOT NULL CHECK (adults BETWEEN 1 AND 20),
  quoted_total_tzs bigint NOT NULL CHECK (quoted_total_tzs > 0),
  guest_name text NOT NULL CHECK (length(trim(guest_name)) BETWEEN 2 AND 200),
  guest_email text NOT NULL CHECK (length(trim(guest_email)) BETWEEN 3 AND 254),
  guest_locale text NOT NULL CHECK (guest_locale IN ('en', 'sw')),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'declined')),
  reservation_id uuid,
  request_key uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (room_id, property_id) REFERENCES rooms(id, property_id) ON DELETE RESTRICT,
  FOREIGN KEY (rate_plan_id, property_id) REFERENCES rate_plans(id, property_id) ON DELETE RESTRICT,
  FOREIGN KEY (reservation_id, property_id) REFERENCES reservations(id, property_id) ON DELETE RESTRICT,
  CHECK (departure > arrival),
  UNIQUE (property_id, request_key)
);
CREATE INDEX booking_inquiries_property_idx ON booking_inquiries (property_id, status, created_at DESC);
CREATE TRIGGER reservation_nights_immutable BEFORE UPDATE OR DELETE ON reservation_nights
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_changes();
CREATE TRIGGER refund_records_immutable BEFORE UPDATE OR DELETE ON refund_records
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_changes();
CREATE TRIGGER commercial_documents_immutable BEFORE UPDATE OR DELETE ON commercial_documents
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_changes();
CREATE TRIGGER ota_imports_immutable BEFORE UPDATE OR DELETE ON ota_imports
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_changes();
