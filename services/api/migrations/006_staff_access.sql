ALTER TABLE staff_memberships DROP CONSTRAINT staff_memberships_role_check;
ALTER TABLE staff_memberships ADD CONSTRAINT staff_memberships_role_check
  CHECK (role IN ('owner','manager','front_desk','housekeeping','finance','maintenance'));
ALTER TABLE staff_memberships ADD COLUMN property_id uuid;
ALTER TABLE staff_memberships ADD CONSTRAINT staff_membership_property_fk
  FOREIGN KEY (property_id, organization_id) REFERENCES properties(id, organization_id) ON DELETE RESTRICT;
ALTER TABLE staff_memberships DROP CONSTRAINT staff_memberships_organization_id_identity_subject_key;
CREATE UNIQUE INDEX staff_membership_scope_unique ON staff_memberships
  (organization_id, identity_subject, property_id) WHERE property_id IS NOT NULL;
CREATE UNIQUE INDEX staff_membership_organization_unique ON staff_memberships
  (organization_id, identity_subject) WHERE property_id IS NULL;

ALTER TABLE property_team ADD COLUMN identity_subject text;
CREATE UNIQUE INDEX property_team_identity_unique ON property_team(property_id, identity_subject)
  WHERE identity_subject IS NOT NULL;
CREATE TABLE staff_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  team_member_id uuid NOT NULL REFERENCES property_team(id) ON DELETE RESTRICT,
  email text NOT NULL,
  access_role text NOT NULL CHECK (access_role IN ('manager','front_desk','housekeeping','finance','maintenance')),
  invited_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  UNIQUE (property_id, email),
  UNIQUE (team_member_id),
  FOREIGN KEY (team_member_id, property_id) REFERENCES property_team(id, property_id)
);
CREATE INDEX staff_invitations_pending_email_idx ON staff_invitations(lower(email)) WHERE accepted_at IS NULL;
