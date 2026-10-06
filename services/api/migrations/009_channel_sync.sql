ALTER TABLE channel_connections ADD COLUMN sync_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE channel_connections ADD COLUMN last_feed_at timestamptz;
ALTER TABLE channel_connections ADD COLUMN next_poll_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE channel_connections ADD COLUMN last_full_sync_at timestamptz;
ALTER TABLE channel_connections ADD COLUMN webhook_id uuid;
ALTER TABLE channel_connections ADD COLUMN last_webhook_at timestamptz;
ALTER TABLE channel_connections ADD COLUMN next_dispatch_at timestamptz NOT NULL DEFAULT now();

-- Transactional outbox: application changes and their delivery intent commit together.
CREATE TABLE channel_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES channel_connections(id),
  kind text NOT NULL CHECK(kind IN ('availability','restrictions','feed','messages','send_message')),
  status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','succeeded','failed','uncertain')),
  from_date date,
  to_date date,
  payload jsonb NOT NULL DEFAULT '{}',
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz,
  error_code text,
  task_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(to_date IS NULL OR to_date > from_date)
);
CREATE UNIQUE INDEX channel_jobs_coalesce ON channel_jobs(connection_id,kind)
  WHERE status='queued' AND kind IN ('availability','restrictions','feed','messages');
CREATE INDEX channel_jobs_dispatch ON channel_jobs(available_at) WHERE status='queued';

CREATE FUNCTION queue_channel_job(cid uuid, job_kind text, date_from date DEFAULT NULL, date_to date DEFAULT NULL)
RETURNS void LANGUAGE sql AS $$
 INSERT INTO channel_jobs(connection_id,kind,from_date,to_date,available_at)
 SELECT id,job_kind,date_from,date_to,now()+interval '5 seconds'
 FROM channel_connections WHERE id=cid AND sync_enabled
 ON CONFLICT(connection_id,kind) WHERE status='queued' AND kind IN ('availability','restrictions','feed','messages')
 DO UPDATE SET from_date=LEAST(channel_jobs.from_date,EXCLUDED.from_date),
 to_date=GREATEST(channel_jobs.to_date,EXCLUDED.to_date);
$$;

CREATE FUNCTION channel_inventory_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pid uuid; cid uuid; lo date; hi date; local_today date; k text;
BEGIN
 IF TG_TABLE_NAME='rate_calendar' THEN
   SELECT property_id INTO pid FROM rate_plans WHERE id=COALESCE(NEW.rate_plan_id,OLD.rate_plan_id);
 ELSE pid=COALESCE(NEW.property_id,OLD.property_id); END IF;
 SELECT c.id,(now() AT TIME ZONE p.time_zone)::date INTO cid,local_today
 FROM channel_connections c JOIN properties p ON p.id=c.property_id WHERE c.property_id=pid AND c.sync_enabled;
 IF cid IS NULL THEN RETURN NULL; END IF;
 lo=local_today; hi=local_today+500;
 IF TG_TABLE_NAME='reservations' THEN
   lo=GREATEST(local_today,LEAST(NEW.arrival,OLD.arrival));
   hi=LEAST(local_today+500,GREATEST(NEW.departure,OLD.departure));
 ELSIF TG_TABLE_NAME IN ('rate_calendar','selling_rules') THEN
   lo=GREATEST(local_today,LEAST(NEW.stay_date,OLD.stay_date));
   hi=LEAST(local_today+500,GREATEST(NEW.stay_date,OLD.stay_date)+1);
 END IF;
 IF hi<=lo THEN RETURN NULL; END IF;
 k=CASE WHEN TG_TABLE_NAME IN ('rate_calendar','selling_rules','rate_plans') THEN 'restrictions' ELSE 'availability' END;
 PERFORM queue_channel_job(cid,k,lo,hi);
 RETURN NULL;
END;
$$;
CREATE TRIGGER reservations_channel_queue AFTER INSERT OR UPDATE OR DELETE ON reservations FOR EACH ROW EXECUTE FUNCTION channel_inventory_changed();
CREATE TRIGGER rooms_channel_queue AFTER INSERT OR UPDATE OR DELETE ON rooms FOR EACH ROW EXECUTE FUNCTION channel_inventory_changed();
CREATE TRIGGER maintenance_channel_queue AFTER INSERT OR UPDATE OR DELETE ON maintenance_tickets FOR EACH ROW EXECUTE FUNCTION channel_inventory_changed();
CREATE TRIGGER rates_channel_queue AFTER INSERT OR UPDATE OR DELETE ON rate_plans FOR EACH ROW EXECUTE FUNCTION channel_inventory_changed();
CREATE TRIGGER rate_calendar_channel_queue AFTER INSERT OR UPDATE OR DELETE ON rate_calendar FOR EACH ROW EXECUTE FUNCTION channel_inventory_changed();
CREATE TRIGGER rules_channel_queue AFTER INSERT OR UPDATE OR DELETE ON selling_rules FOR EACH ROW EXECUTE FUNCTION channel_inventory_changed();

-- Only a whitelisted, card-free booking representation is retained.
CREATE TABLE channel_revisions (
  connection_id uuid NOT NULL REFERENCES channel_connections(id),
  revision_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  provider_created_at timestamptz NOT NULL,
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz,
  PRIMARY KEY(connection_id,revision_id)
);
CREATE TABLE channel_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES channel_connections(id),
  booking_id uuid NOT NULL,
  revision_id uuid NOT NULL,
  provider_created_at timestamptz NOT NULL,
  reference text NOT NULL,
  channel text NOT NULL,
  state text NOT NULL CHECK(state IN ('imported','needs_attention','cancelled')),
  issue text,
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(connection_id,booking_id),
  FOREIGN KEY(connection_id,revision_id) REFERENCES channel_revisions(connection_id,revision_id)
);
CREATE TABLE channel_booking_rooms (
  channel_booking_id uuid NOT NULL REFERENCES channel_bookings(id),
  reservation_id uuid NOT NULL UNIQUE REFERENCES reservations(id),
  revision_id uuid NOT NULL,
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY(channel_booking_id,reservation_id)
);
CREATE TABLE channel_webhook_receipts (
  connection_id uuid NOT NULL REFERENCES channel_connections(id),
  fingerprint text NOT NULL,
  event text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(connection_id,fingerprint)
);
CREATE TABLE channel_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES channel_connections(id),
  external_id uuid NOT NULL,
  booking_id uuid,
  title text NOT NULL,
  provider text NOT NULL,
  is_closed boolean NOT NULL DEFAULT false,
  last_message_at timestamptz,
  UNIQUE(connection_id,external_id)
);
CREATE TABLE channel_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES channel_threads(id),
  external_id uuid,
  direction text NOT NULL CHECK(direction IN ('guest','property')),
  body text NOT NULL,
  status text NOT NULL CHECK(status IN ('received','queued','sent','failed','uncertain')),
  request_key uuid,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(thread_id,external_id),
  UNIQUE(thread_id,request_key)
);
