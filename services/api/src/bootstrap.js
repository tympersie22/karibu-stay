import { Client } from "pg";

const {
  DATABASE_URL: databaseUrl,
  BOOTSTRAP_ORGANIZATION: organizationName,
  BOOTSTRAP_ORGANIZATION_ID: existingOrganizationId,
  BOOTSTRAP_PROPERTY: propertyName,
  BOOTSTRAP_JURISDICTION: jurisdiction,
  BOOTSTRAP_OWNER_SUBJECT: ownerSubject,
} = process.env;
if (
  !databaseUrl ||
  !organizationName ||
  !propertyName ||
  !ownerSubject ||
  !["mainland", "zanzibar"].includes(jurisdiction)
)
  throw new Error(
    "Set DATABASE_URL, BOOTSTRAP_ORGANIZATION, BOOTSTRAP_PROPERTY, BOOTSTRAP_JURISDICTION and BOOTSTRAP_OWNER_SUBJECT",
  );
if (
  organizationName.trim().length < 2 ||
  propertyName.trim().length < 2 ||
  !/^user_[a-zA-Z0-9]+$/.test(ownerSubject)
)
  throw new Error(
    "Invalid organization, property or verified Clerk user subject",
  );
if (existingOrganizationId && !/^[0-9a-f-]{36}$/i.test(existingOrganizationId))
  throw new Error("Invalid organization ID");
const db = new Client({ connectionString: databaseUrl });
await db.connect();
try {
  await db.query("BEGIN");
  let organization;
  if (existingOrganizationId) {
    organization = (
      await db.query(
        `SELECT o.id FROM organizations o JOIN staff_memberships m ON m.organization_id=o.id
      WHERE o.id=$1 AND m.identity_subject=$2 AND m.role='owner' AND m.property_id IS NULL AND m.revoked_at IS NULL
      FOR UPDATE OF o`,
        [existingOrganizationId, ownerSubject],
      )
    ).rows[0];
    if (!organization)
      throw new Error(
        "Adding a property requires the explicit organization ID and its existing active owner",
      );
  } else {
    // Never merge customers by business name or silently grant ownership of an existing tenant.
    organization = (
      await db.query(
        "INSERT INTO organizations(name) VALUES($1) RETURNING id",
        [organizationName.trim()],
      )
    ).rows[0];
    await db.query(
      "INSERT INTO staff_memberships(organization_id,identity_subject,role) VALUES($1,$2,'owner')",
      [organization.id, ownerSubject],
    );
  }
  const property = (
    await db.query(
      `INSERT INTO properties(organization_id,name,jurisdiction) VALUES($1,$2,$3)
    ON CONFLICT(organization_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING id,name,jurisdiction`,
      [organization.id, propertyName.trim(), jurisdiction],
    )
  ).rows[0];
  if (property.jurisdiction !== jurisdiction)
    throw new Error("Existing property has a different jurisdiction");
  await db.query("COMMIT");
  console.log(
    JSON.stringify({
      organization_id: organization.id,
      property_id: property.id,
      property_name: property.name,
    }),
  );
} catch (error) {
  await db.query("ROLLBACK");
  if (error.code === "23505")
    throw new Error(
      "Organization name already exists. Do not merge clients by name. Use a distinct business name or the explicit organization ID with its existing owner.",
    );
  throw error;
} finally {
  await db.end();
}
