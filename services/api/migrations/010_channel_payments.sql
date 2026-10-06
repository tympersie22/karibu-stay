-- Each merchant operation has a durable idempotency key before contacting the provider.
-- Ambiguous network outcomes are held, never automatically recharged or refunded.
CREATE TABLE channel_payment_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id),
  connection_id uuid NOT NULL REFERENCES channel_connections(id),
  channel_booking_id uuid NOT NULL REFERENCES channel_bookings(id),
  reservation_id uuid NOT NULL,
  kind text NOT NULL CHECK(kind IN ('charge','refund')),
  parent_id uuid REFERENCES channel_payment_operations(id),
  request_key uuid NOT NULL,
  amount numeric(20,2) NOT NULL CHECK(amount>0),
  currency text NOT NULL CHECK(currency IN ('TZS','USD','GBP')),
  tzs_per_unit numeric(18,6) NOT NULL CHECK(tzs_per_unit>0),
  amount_tzs bigint NOT NULL CHECK(amount_tzs>0),
  status text NOT NULL CHECK(status IN ('submitting','succeeded','declined','uncertain')),
  provider_payment_id uuid,
  provider_transaction_id uuid,
  ledger_entry_id uuid UNIQUE REFERENCES folio_entries(id),
  reason text NOT NULL,
  error_code text,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE(property_id,request_key),
  UNIQUE(connection_id,provider_transaction_id),
  FOREIGN KEY(reservation_id,property_id) REFERENCES reservations(id,property_id),
  CHECK((kind='charge' AND parent_id IS NULL) OR (kind='refund' AND parent_id IS NOT NULL))
);
