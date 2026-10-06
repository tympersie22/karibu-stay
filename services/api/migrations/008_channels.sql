-- Connections start in preparation. This release cannot activate OTA writes.
CREATE TABLE channel_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL UNIQUE REFERENCES properties(id) ON DELETE RESTRICT,
  provider text NOT NULL DEFAULT 'channex' CHECK (provider = 'channex'),
  environment text NOT NULL DEFAULT 'staging' CHECK (environment IN ('staging','production')),
  external_property_id uuid,
  channels text[] NOT NULL DEFAULT ARRAY['booking_com','airbnb'],
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','verified','paused')),
  catalog jsonb NOT NULL DEFAULT '{"room_types":[],"rate_plans":[]}'::jsonb,
  verified_at timestamptz,
  last_attempt_at timestamptz,
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, property_id),
  UNIQUE (environment, external_property_id)
);
CREATE TABLE channel_room_mappings (
  connection_id uuid NOT NULL REFERENCES channel_connections(id) ON DELETE RESTRICT,
  room_type text NOT NULL,
  external_room_type_id uuid NOT NULL,
  PRIMARY KEY (connection_id, room_type),
  UNIQUE (connection_id, external_room_type_id)
);
CREATE TABLE channel_rate_mappings (
  connection_id uuid NOT NULL,
  property_id uuid NOT NULL,
  rate_plan_id uuid NOT NULL,
  external_rate_plan_id uuid NOT NULL,
  PRIMARY KEY (connection_id, rate_plan_id),
  FOREIGN KEY (connection_id,property_id) REFERENCES channel_connections(id,property_id) ON DELETE RESTRICT,
  FOREIGN KEY (rate_plan_id,property_id) REFERENCES rate_plans(id,property_id) ON DELETE RESTRICT,
  UNIQUE (connection_id, external_rate_plan_id)
);
CREATE TABLE channel_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  kind text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('success','attention','error')),
  code text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX channel_events_property_time ON channel_events(property_id,created_at DESC);
CREATE TRIGGER channel_events_immutable BEFORE UPDATE OR DELETE ON channel_events
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_changes();
CREATE TABLE selling_rules (
  property_id uuid NOT NULL,
  rate_plan_id uuid NOT NULL,
  stay_date date NOT NULL,
  stop_sell boolean NOT NULL DEFAULT false,
  closed_to_arrival boolean NOT NULL DEFAULT false,
  closed_to_departure boolean NOT NULL DEFAULT false,
  min_stay integer NOT NULL DEFAULT 1 CHECK (min_stay BETWEEN 1 AND 365),
  max_stay integer NOT NULL DEFAULT 365 CHECK (max_stay BETWEEN 1 AND 365),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (max_stay >= min_stay),
  PRIMARY KEY (rate_plan_id, stay_date),
  FOREIGN KEY (rate_plan_id,property_id) REFERENCES rate_plans(id,property_id) ON DELETE RESTRICT
);
CREATE INDEX selling_rules_property_date ON selling_rules(property_id,stay_date);
