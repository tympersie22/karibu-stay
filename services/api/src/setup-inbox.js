// Operator-only CLI: never expose this through a public or hotel-owner route.
import { Client } from "pg";
const [command = "list", requestId, status] = process.argv.slice(2);
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const db = new Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  if (command === "purge") {
    const result = await db.query(
      "DELETE FROM setup_requests WHERE expires_at < now()",
    );
    console.log(JSON.stringify({ expired_requests_removed: result.rowCount }));
  } else if (command === "list") {
    const result =
      await db.query(`SELECT id,hotel_name,location,room_count,property_count,plan,status,created_at
      FROM setup_requests WHERE expires_at>now() ORDER BY created_at DESC LIMIT 100`);
    console.log(JSON.stringify(result.rows, null, 2));
  } else if (
    ["show", "status"].includes(command) &&
    /^[0-9a-f-]{36}$/i.test(requestId || "")
  ) {
    if (command === "status") {
      if (!["new", "contacted", "qualified", "closed"].includes(status))
        throw new Error("Invalid status");
      const result = await db.query(
        "UPDATE setup_requests SET status=$2,updated_at=now() WHERE id=$1 AND expires_at>now() RETURNING id,status",
        [requestId, status],
      );
      console.log(JSON.stringify(result.rows));
    } else {
      const result = await db.query(
        `SELECT id,contact_name,email,hotel_name,location,room_count,property_count,plan,locale,status,created_at
        FROM setup_requests WHERE id=$1 AND expires_at>now()`,
        [requestId],
      );
      console.log(JSON.stringify(result.rows, null, 2));
    }
  } else
    throw new Error(
      "Usage: setup-inbox.js list | show <id> | status <id> new|contacted|qualified|closed | purge",
    );
} finally {
  await db.end();
}
