import { Client } from "pg";

const {
  DATABASE_URL: databaseUrl,
  BOOTSTRAP_ORGANIZATION: organizationName,
  BOOTSTRAP_PROPERTY: propertyName,
  BOOTSTRAP_JURISDICTION: jurisdiction,
  BOOTSTRAP_OWNER_SUBJECT: ownerSubject,
} = process.env;
if (!databaseUrl || !organizationName || !propertyName || !ownerSubject ||
    !["mainland", "zanzibar"].includes(jurisdiction)) {
  throw new Error("Set DATABASE_URL, BOOTSTRAP_ORGANIZATION, BOOTSTRAP_PROPERTY, BOOTSTRAP_JURISDICTION, BOOTSTRAP_OWNER_SUBJECT");
}
if (organizationName.trim().length < 2 || propertyName.trim().length < 2 || !/^user_[a-zA-Z0-9]+$/.test(ownerSubject)) {
  throw new Error("Invalid organization, property or Clerk user subject");
}
const db = new Client({ connectionString: databaseUrl });
await db.connect();
try {
  await db.query("BEGIN");
  const organization = (await db.query(`INSERT INTO organizations (name) VALUES ($1)
    ON CONFLICT (lower(name)) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [organizationName.trim()])).rows[0];
  const property = (await db.query(`INSERT INTO properties (organization_id, name, jurisdiction)
    VALUES ($1,$2,$3) ON CONFLICT (organization_id, name) DO UPDATE
    SET name = EXCLUDED.name RETURNING id, name, jurisdiction`,
    [organization.id, propertyName.trim(), jurisdiction])).rows[0];
  if (property.jurisdiction !== jurisdiction) throw new Error("Existing property has a different jurisdiction");
  await db.query(`INSERT INTO staff_memberships (organization_id, identity_subject, role)
    VALUES ($1,$2,'owner') ON CONFLICT (organization_id, identity_subject) WHERE property_id IS NULL DO UPDATE
    SET role = 'owner', revoked_at = NULL`, [organization.id, ownerSubject]);
  await db.query("COMMIT");
  console.log(JSON.stringify({ organization_id: organization.id, property_id: property.id, property_name: property.name }));
} catch (error) {
  await db.query("ROLLBACK");
  throw error;
} finally {
  await db.end();
}
