-- Sales/setup enquiries are not hotel accounts and grant no access.
CREATE TABLE setup_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_key uuid NOT NULL UNIQUE,
  fingerprint text NOT NULL,
  contact_name text NOT NULL,
  email text NOT NULL,
  hotel_name text NOT NULL,
  location text NOT NULL,
  room_count integer NOT NULL CHECK(room_count BETWEEN 1 AND 10000),
  property_count integer NOT NULL CHECK(property_count BETWEEN 1 AND 1000),
  plan text NOT NULL CHECK(plan IN ('essential','growth','collection')),
  locale text NOT NULL CHECK(locale IN ('en','sw')),
  status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','contacted','qualified','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '90 days'
);
CREATE INDEX setup_requests_queue ON setup_requests(status,created_at DESC);
CREATE INDEX setup_requests_email ON setup_requests(email,created_at DESC);
