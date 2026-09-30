-- This is only an identity/configuration foundation. It is not a booking or folio schema.
CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  jurisdiction text NOT NULL CHECK (jurisdiction IN ('mainland', 'zanzibar')),
  time_zone text NOT NULL DEFAULT 'Africa/Dar_es_Salaam',
  currency_code char(3) NOT NULL DEFAULT 'TZS',
  default_locale text NOT NULL DEFAULT 'en' CHECK (default_locale IN ('en', 'sw')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, name),
  UNIQUE (id, organization_id)
);
CREATE INDEX properties_organization_id_idx ON properties (organization_id);

CREATE TABLE staff_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  identity_subject text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'manager', 'front_desk', 'housekeeping', 'finance')),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  UNIQUE (organization_id, identity_subject)
);
CREATE INDEX staff_memberships_identity_subject_idx ON staff_memberships (identity_subject);
