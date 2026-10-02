CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  number text NOT NULL CHECK (length(trim(number)) BETWEEN 1 AND 32),
  room_type text NOT NULL CHECK (length(trim(room_type)) BETWEEN 1 AND 100),
  nightly_rate_tzs bigint NOT NULL CHECK (nightly_rate_tzs > 0),
  housekeeping_status text NOT NULL DEFAULT 'ready' CHECK (housekeeping_status IN ('ready', 'dirty', 'inspect')),
  blocked_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (property_id, number),
  UNIQUE (id, property_id),
  CHECK (blocked_reason IS NULL OR length(trim(blocked_reason)) > 0)
);
CREATE INDEX rooms_property_id_idx ON rooms (property_id);

CREATE TABLE reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  room_id uuid NOT NULL,
  guest_name text NOT NULL CHECK (length(trim(guest_name)) BETWEEN 2 AND 200),
  guest_email text,
  arrival date NOT NULL,
  departure date NOT NULL,
  adults integer NOT NULL CHECK (adults BETWEEN 1 AND 20),
  source text NOT NULL CHECK (source IN ('direct', 'walk_in', 'booking_com', 'other')),
  guest_locale text NOT NULL DEFAULT 'en' CHECK (guest_locale IN ('en', 'sw')),
  nightly_rate_tzs bigint NOT NULL CHECK (nightly_rate_tzs > 0),
  request_key uuid NOT NULL,
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'inhouse', 'departed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (departure > arrival),
  CHECK (guest_email IS NULL OR length(trim(guest_email)) BETWEEN 3 AND 254),
  FOREIGN KEY (room_id, property_id) REFERENCES rooms(id, property_id) ON DELETE RESTRICT,
  UNIQUE (id, property_id),
  UNIQUE (property_id, request_key),
  CONSTRAINT reservations_no_room_overlap EXCLUDE USING gist (
    room_id WITH =,
    daterange(arrival, departure, '[)') WITH &&
  ) WHERE (status <> 'cancelled')
);
CREATE INDEX reservations_property_arrival_idx ON reservations (property_id, arrival);
CREATE INDEX reservations_property_status_idx ON reservations (property_id, status);

CREATE TABLE folio_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL,
  reservation_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('room_charge', 'extra_charge', 'payment', 'adjustment')),
  amount_tzs bigint NOT NULL CHECK (amount_tzs <> 0),
  description text NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 300),
  payment_method text CHECK (payment_method IN ('cash', 'bank_transfer', 'mobile_money', 'card_external')),
  external_reference text,
  request_key uuid,
  created_by_subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (reservation_id, property_id) REFERENCES reservations(id, property_id) ON DELETE RESTRICT,
  CHECK ((kind = 'payment' AND amount_tzs < 0 AND payment_method IS NOT NULL)
      OR (kind <> 'payment' AND payment_method IS NULL))
);
CREATE INDEX folio_entries_reservation_idx ON folio_entries (reservation_id, created_at);
CREATE UNIQUE INDEX folio_entries_property_request_key_idx ON folio_entries (property_id, request_key)
  WHERE request_key IS NOT NULL;

CREATE TABLE audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  actor_subject text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_events_property_created_idx ON audit_events (property_id, created_at DESC);

CREATE FUNCTION prevent_ledger_changes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ledger and audit records are append-only';
END;
$$;
CREATE TRIGGER folio_entries_immutable BEFORE UPDATE OR DELETE ON folio_entries
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_changes();
CREATE TRIGGER audit_events_immutable BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_changes();
