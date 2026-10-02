ALTER TABLE properties ADD COLUMN is_reference boolean NOT NULL DEFAULT false;
ALTER TABLE properties ADD COLUMN reference_seeded_at timestamptz;
ALTER TABLE properties ADD COLUMN profile jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE property_team (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 100),
  role text NOT NULL CHECK (length(trim(role)) BETWEEN 2 AND 100),
  specialty text NOT NULL DEFAULT '',
  capacity integer NOT NULL DEFAULT 5 CHECK (capacity BETWEEN 1 AND 50),
  email text,
  UNIQUE (id, property_id)
);
ALTER TABLE maintenance_tickets ADD COLUMN assigned_to uuid;
ALTER TABLE maintenance_tickets ADD COLUMN due_at timestamptz;
ALTER TABLE maintenance_tickets ADD COLUMN estimate_tzs bigint NOT NULL DEFAULT 0 CHECK (estimate_tzs >= 0);
ALTER TABLE maintenance_tickets ADD COLUMN approved_tzs bigint NOT NULL DEFAULT 0 CHECK (approved_tzs >= 0);
ALTER TABLE maintenance_tickets ADD COLUMN requested_extra_tzs bigint NOT NULL DEFAULT 0 CHECK (requested_extra_tzs >= 0);
ALTER TABLE maintenance_tickets ADD COLUMN extra_reason text NOT NULL DEFAULT '';
ALTER TABLE maintenance_tickets ADD COLUMN checklist jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE maintenance_tickets ADD CONSTRAINT maintenance_assignee_property_fk
  FOREIGN KEY (assigned_to, property_id) REFERENCES property_team(id, property_id) ON DELETE RESTRICT;
CREATE TABLE maintenance_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES maintenance_tickets(id) ON DELETE RESTRICT,
  action text NOT NULL,
  note text NOT NULL DEFAULT '',
  actor_subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX maintenance_events_ticket_idx ON maintenance_events(ticket_id, created_at);
CREATE TRIGGER maintenance_events_immutable BEFORE UPDATE OR DELETE ON maintenance_events
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_changes();
