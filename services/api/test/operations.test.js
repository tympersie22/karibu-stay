import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || !/karibu_ops_test_/.test(databaseUrl)) {
  throw new Error("Integration tests require an isolated karibu_ops_test_ database");
}
const db = new Pool({ connectionString: databaseUrl });
const issuer = "https://test.clerk.accounts.dev";
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const publicPem = publicKey.export({ type: "spki", format: "pem" });
const base64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
function token(sub) {
  const now = Math.floor(Date.now() / 1000);
  const data = `${base64({ alg: "RS256", typ: "JWT" })}.${base64({
    iss: issuer, sub, sid: "sess_test", iat: now, nbf: now, exp: now + 300,
  })}`;
  return `${data}.${sign("RSA-SHA256", Buffer.from(data), privateKey).toString("base64url")}`;
}
let server, url, p1, p2, roomId, reservationId;
async function request(path, sub, method = "GET", body, requestKey = randomUUID()) {
  const response = await fetch(url + path, {
    method,
    headers: {
      ...(sub ? { authorization: `Bearer ${token(sub)}` } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
      ...(method === "POST" ? { "idempotency-key": requestKey } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json() };
}
before(async () => {
  const runId = randomUUID();
  const org1 = (await db.query("INSERT INTO organizations (name) VALUES ($1) RETURNING id", [`Test Zanzibar ${runId}`])).rows[0].id;
  const org2 = (await db.query("INSERT INTO organizations (name) VALUES ($1) RETURNING id", [`Test Mainland ${runId}`])).rows[0].id;
  p1 = (await db.query("INSERT INTO properties (organization_id, name, jurisdiction) VALUES ($1,'Test Hotel','zanzibar') RETURNING id", [org1])).rows[0].id;
  p2 = (await db.query("INSERT INTO properties (organization_id, name, jurisdiction) VALUES ($1,'Other Hotel','mainland') RETURNING id", [org2])).rows[0].id;
  for (const [org, sub, role] of [[org1,"owner_test","owner"],[org1,"house_test","housekeeping"],
    [org1,"finance_test","finance"],[org1,"desk_test","front_desk"],[org2,"other_test","owner"]]) {
    await db.query("INSERT INTO staff_memberships (organization_id, identity_subject, role) VALUES ($1,$2,$3)", [org,sub,role]);
  }
  const port = 39000 + Math.floor(Math.random() * 10000);
  url = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ["src/server.js"], {
    cwd: new URL("../", import.meta.url),
    env: { ...process.env, PORT: String(port), CLERK_JWT_KEY: publicPem, CLERK_ISSUER: issuer, ALLOWED_ORIGINS: "" },
    stdio: "pipe",
  });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(url + "/ready")).ok) return; } catch {}
    if (server.exitCode !== null) throw new Error("API exited before readiness");
    await delay(100);
  }
  throw new Error("API did not become ready");
});
after(async () => {
  if (server && server.exitCode === null) { server.kill("SIGTERM"); await new Promise((resolve) => server.once("exit", resolve)); }
  await db.end();
});

test("deny unauthenticated, unassigned, and wrong-property staff", async () => {
  assert.equal((await request("/v1/me")).status, 401);
  assert.deepEqual((await request("/v1/me", "stranger_test")).body.properties, []);
  assert.equal((await request(`/v1/properties/${p1}/rooms`, "other_test")).status, 404);
});
test("enforce room roles and housekeeping", async () => {
  assert.equal((await request(`/v1/properties/${p1}/rooms`, "house_test", "POST",
    { number: "101", room_type: "Double", nightly_rate_tzs: 200000 })).status, 403);
  const created = await request(`/v1/properties/${p1}/rooms`, "owner_test", "POST",
    { number: "101", room_type: "Double", nightly_rate_tzs: 200000 });
  assert.equal(created.status, 201);
  roomId = created.body.room.id;
  assert.equal((await request(`/v1/properties/${p1}/rooms/${roomId}`, "house_test", "PATCH",
    { blocked_reason: "maintenance" })).status, 403);
  assert.equal((await request(`/v1/properties/${p1}/rooms/${roomId}`, "house_test", "PATCH",
    { housekeeping_status: "dirty" })).status, 200);
  assert.equal((await request(`/v1/properties/${p1}/reservations?from=2026-09-01&to=2026-10-01`, "house_test")).status, 403);
});
test("database rejects overlapping bookings and cross-property room references", async () => {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date());
  const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
  const input = { room_id: roomId, guest_name: "Test Guest", arrival: today, departure: tomorrow,
    adults: 2, source: "direct", guest_locale: "sw" };
  assert.equal((await request(`/v1/properties/${p2}/reservations`, "other_test", "POST", input)).status, 404);
  const pair = await Promise.all([
    request(`/v1/properties/${p1}/reservations`, "desk_test", "POST", input),
    request(`/v1/properties/${p1}/reservations`, "desk_test", "POST", input),
  ]);
  assert.deepEqual(pair.map((item) => item.status).sort(), [201, 409]);
  reservationId = pair.find((item) => item.status === 201).body.reservation.id;
  assert.equal(pair.find((item) => item.status === 409).body.error, "room_unavailable");
});
test("check-in, role-limited payment recording and check-out are auditable", async () => {
  const path = `/v1/properties/${p1}/reservations/${reservationId}`;
  assert.equal((await request(path + "/check-in", "desk_test", "POST")).body.error, "room_not_ready");
  assert.equal((await request(`/v1/properties/${p1}/rooms/${roomId}`, "house_test", "PATCH",
    { housekeeping_status: "ready" })).status, 200);
  assert.equal((await request(path + "/check-in", "desk_test", "POST")).status, 200);
  assert.equal((await request(path + "/check-out", "desk_test", "POST")).body.error, "balance_due");
  assert.equal((await request(path + "/payments", "desk_test", "POST", { amount_tzs: 200000, method: "cash" })).status, 403);
  const paymentKey = randomUUID();
  assert.equal((await request(path + "/payments", "finance_test", "POST", { amount_tzs: 100000, method: "cash" }, paymentKey)).status, 201);
  assert.equal((await request(path + "/payments", "finance_test", "POST", { amount_tzs: 100000, method: "cash" }, paymentKey)).status, 409);
  assert.equal((await request(path + "/payments", "finance_test", "POST", { amount_tzs: 100000, method: "cash" })).status, 201);
  assert.equal((await request(path + "/check-out", "desk_test", "POST")).status, 200);
  const folio = await request(path + "/folio", "owner_test");
  assert.equal(folio.status, 200);
  assert.equal(folio.body.entries.reduce((sum, entry) => sum + Number(entry.amount_tzs), 0), 0);
  const entryId = folio.body.entries[0].id;
  await assert.rejects(db.query("DELETE FROM folio_entries WHERE id = $1", [entryId]), /append-only/);
  const actions = await db.query("SELECT action FROM audit_events WHERE property_id = $1 ORDER BY created_at", [p1]);
  assert.ok(actions.rows.some((row) => row.action === "payment.recorded"));
});
