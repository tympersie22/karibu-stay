import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
import { seedReferenceHotel } from "../src/reference-hotel.js";
import { createStaffAccess } from "../src/staff-access.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || !/karibu_ops_test_/.test(databaseUrl)) {
  throw new Error(
    "Integration tests require an isolated karibu_ops_test_ database",
  );
}
const db = new Pool({ connectionString: databaseUrl });
const issuer = "https://test.clerk.accounts.dev";
const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const publicPem = publicKey.export({ type: "spki", format: "pem" });
const base64 = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
function token(sub) {
  const now = Math.floor(Date.now() / 1000);
  const data = `${base64({ alg: "RS256", typ: "JWT" })}.${base64({
    iss: issuer,
    sub,
    sid: "sess_test",
    iat: now,
    nbf: now,
    exp: now + 300,
  })}`;
  return `${data}.${sign("RSA-SHA256", Buffer.from(data), privateKey).toString("base64url")}`;
}
let server, url, p1, p2, roomId, reservationId;
async function request(
  path,
  sub,
  method = "GET",
  body,
  requestKey = randomUUID(),
) {
  const response = await fetch(url + path, {
    method,
    headers: {
      ...(sub ? { authorization: `Bearer ${token(sub)}` } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
      ...(method === "POST" ? { "idempotency-key": requestKey } : {}),
      ...(path.startsWith("/v1/public/") && method === "POST"
        ? { "x-public-booking-token": "synthetic-test-token" }
        : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json() };
}
before(async () => {
  const runId = randomUUID();
  const org1 = (
    await db.query(
      "INSERT INTO organizations (name) VALUES ($1) RETURNING id",
      [`Test Zanzibar ${runId}`],
    )
  ).rows[0].id;
  const org2 = (
    await db.query(
      "INSERT INTO organizations (name) VALUES ($1) RETURNING id",
      [`Test Mainland ${runId}`],
    )
  ).rows[0].id;
  p1 = (
    await db.query(
      "INSERT INTO properties (organization_id, name, jurisdiction) VALUES ($1,'Test Hotel','zanzibar') RETURNING id",
      [org1],
    )
  ).rows[0].id;
  p2 = (
    await db.query(
      "INSERT INTO properties (organization_id, name, jurisdiction) VALUES ($1,'Other Hotel','mainland') RETURNING id",
      [org2],
    )
  ).rows[0].id;
  for (const [org, sub, role] of [
    [org1, "owner_test", "owner"],
    [org1, "house_test", "housekeeping"],
    [org1, "finance_test", "finance"],
    [org1, "desk_test", "front_desk"],
    [org2, "other_test", "owner"],
  ]) {
    await db.query(
      "INSERT INTO staff_memberships (organization_id, identity_subject, role) VALUES ($1,$2,$3)",
      [org, sub, role],
    );
  }
  const port = 39000 + Math.floor(Math.random() * 10000);
  url = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ["src/server.js"], {
    cwd: new URL("../", import.meta.url),
    env: {
      ...process.env,
      PORT: String(port),
      CLERK_JWT_KEY: publicPem,
      CLERK_ISSUER: issuer,
      ALLOWED_ORIGINS: "",
      PUBLIC_SITE_PUBLISHING_ENABLED: "true",
      PUBLIC_INQUIRIES_ENABLED: "true",
      PUBLIC_BOOKING_PROXY_TOKEN: "synthetic-test-token",
    },
    stdio: "pipe",
  });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(url + "/ready")).ok) return;
    } catch {}
    if (server.exitCode !== null)
      throw new Error("API exited before readiness");
    await delay(100);
  }
  throw new Error("API did not become ready");
});
after(async () => {
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await new Promise((resolve) => server.once("exit", resolve));
  }
  await db.end();
});

test("verified email links only the invited hotel and assignee can work without management access", async () => {
  const org = (
    await db.query(
      "INSERT INTO organizations(name) VALUES('Invitation isolation') RETURNING id",
    )
  ).rows[0].id;
  const hotel = (
    await db.query(
      "INSERT INTO properties(organization_id,name,jurisdiction) VALUES($1,'Invited hotel','zanzibar') RETURNING id",
      [org],
    )
  ).rows[0].id;
  const sibling = (
    await db.query(
      "INSERT INTO properties(organization_id,name,jurisdiction) VALUES($1,'Sibling hotel','zanzibar') RETURNING id",
      [org],
    )
  ).rows[0].id;
  const member = (
    await db.query(
      "INSERT INTO property_team(property_id,name,role) VALUES($1,'Invited technician','Maintenance') RETURNING id",
      [hotel],
    )
  ).rows[0].id;
  await db.query(
    "INSERT INTO staff_invitations(property_id,team_member_id,email,access_role,invited_by) VALUES($1,$2,'tech@example.org','maintenance','owner_test')",
    [hotel, member],
  );
  const claimAccess = createStaffAccess({
    pool: db,
    tx: async (work) => {
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const value = await work(client);
        await client.query("COMMIT");
        return value;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
    clerk: {
      users: {
        getUser: async (subject) => ({
          emailAddresses: [
            {
              emailAddress: "tech@example.org",
              verification: {
                status: subject === "verified_tech" ? "verified" : "unverified",
              },
            },
          ],
        }),
      },
    },
    audit: async () => {},
    ApiError: Error,
  });
  await claimAccess.claim("unverified_tech");
  assert.equal(
    (await request("/v1/me", "unverified_tech")).body.properties.length,
    0,
  );
  await claimAccess.claim("verified_tech");
  await claimAccess.claim("verified_tech");
  assert.deepEqual(
    (await request("/v1/me", "verified_tech")).body.properties.map((v) => v.id),
    [hotel],
  );
  assert.equal(
    (await request(`/v1/properties/${sibling}/tasks`, "verified_tech")).status,
    404,
  );
  await db.query(
    "INSERT INTO staff_memberships(organization_id,identity_subject,role) VALUES($1,'invitation_owner','owner')",
    [org],
  );
  const room = (
    await db.query(
      "INSERT INTO rooms(property_id,number,room_type,nightly_rate_tzs) VALUES($1,'901','Suite',150000) RETURNING id",
      [hotel],
    )
  ).rows[0].id;
  const own = (
    await db.query(
      "INSERT INTO maintenance_tickets(property_id,room_id,title,status,assigned_to,checklist) VALUES($1,$2,'Assigned repair','in_progress',$3,'[{\"label\":\"Complete repair\",\"done\":false}]') RETURNING id",
      [hotel, room, member],
    )
  ).rows[0].id;
  const other = (
    await db.query(
      "INSERT INTO maintenance_tickets(property_id,room_id,title) VALUES($1,$2,'Unassigned repair') RETURNING id",
      [hotel, room],
    )
  ).rows[0].id;
  const root = `/v1/properties/${hotel}`;
  const tasks = await request(root + "/tasks", "verified_tech");
  assert.equal(tasks.body.open_count, 1);
  assert.deepEqual(
    tasks.body.tasks.map((v) => v.id),
    [own],
  );
  assert.equal(
    (await request(root + `/work-orders/${own}`, "verified_tech")).body
      .can_update,
    true,
  );
  assert.equal(
    (await request(root + `/work-orders/${other}`, "verified_tech")).status,
    404,
  );
  for (const resource of ["reservations", "workspace", "maintenance", "team"])
    assert.equal(
      (await request(root + "/" + resource, "verified_tech")).status,
      403,
    );
  for (const action of ["assign", "approve_extra", "decline_extra"])
    assert.equal(
      (
        await request(root + `/work-orders/${own}`, "verified_tech", "PATCH", {
          action,
        })
      ).status,
      403,
    );
  assert.equal(
    (
      await request(root + `/work-orders/${other}`, "verified_tech", "PATCH", {
        action: "note",
        note: "Wrong assignee attempt",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request(root + `/work-orders/${own}`, "verified_tech", "PATCH", {
        action: "checklist",
        checklist: [{ label: "Complete repair", done: true }],
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request(root + `/work-orders/${own}`, "verified_tech", "PATCH", {
        action: "resolve",
      })
    ).status,
    200,
  );
  assert.equal(
    (await request(root + "/tasks", "verified_tech")).body.open_count,
    0,
  );
  assert.equal(
    (await request(root + "/team", "invitation_owner")).body.team[0]
      .access_status,
    "active",
  );
});

test("deny unauthenticated, unassigned, and wrong-property staff", async () => {
  assert.equal((await request("/v1/me")).status, 401);
  assert.deepEqual(
    (await request("/v1/me", "stranger_test")).body.properties,
    [],
  );
  assert.equal(
    (await request(`/v1/properties/${p1}/rooms`, "other_test")).status,
    404,
  );
});
test("enforce room roles and housekeeping", async () => {
  assert.equal(
    (
      await request(`/v1/properties/${p1}/rooms`, "house_test", "POST", {
        number: "101",
        room_type: "Double",
        nightly_rate_tzs: 200000,
      })
    ).status,
    403,
  );
  const created = await request(
    `/v1/properties/${p1}/rooms`,
    "owner_test",
    "POST",
    { number: "101", room_type: "Double", nightly_rate_tzs: 200000 },
  );
  assert.equal(created.status, 201);
  roomId = created.body.room.id;
  assert.equal(
    (
      await request(
        `/v1/properties/${p1}/rooms/${roomId}`,
        "house_test",
        "PATCH",
        { blocked_reason: "maintenance" },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await request(
        `/v1/properties/${p1}/rooms/${roomId}`,
        "house_test",
        "PATCH",
        { housekeeping_status: "dirty" },
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await request(
        `/v1/properties/${p1}/reservations?from=2026-09-01&to=2026-10-01`,
        "house_test",
      )
    ).status,
    403,
  );
});
test("create provisional inventory blocked from booking until verified", async () => {
  const created = await request(
    `/v1/properties/${p1}/rooms`,
    "owner_test",
    "POST",
    {
      number: "PROVISIONAL-01",
      room_type: "Standard Double",
      nightly_rate_tzs: 250000,
      blocked_reason: "Pending real inventory verification",
    },
  );
  assert.equal(created.status, 201);
  assert.equal(
    created.body.room.blocked_reason,
    "Pending real inventory verification",
  );
  const provisionalId = created.body.room.id;
  const quote = await request(
    `/v1/properties/${p1}/quote?room_id=${provisionalId}&arrival=${day(2)}&departure=${day(3)}`,
    "owner_test",
  );
  assert.equal(quote.status, 409);
  assert.equal(quote.body.error, "room_blocked");
  assert.equal(
    (
      await request(
        `/v1/properties/${p1}/rooms/${provisionalId}`,
        "house_test",
        "PATCH",
        { room_type: "Standard Double" },
      )
    ).status,
    403,
  );
  const corrected = await request(
    `/v1/properties/${p1}/rooms/${provisionalId}`,
    "owner_test",
    "PATCH",
    {
      number: "901",
      room_type: "Standard Double",
      nightly_rate_tzs: 275000,
    },
  );
  assert.equal(corrected.status, 200);
  assert.equal(corrected.body.room.number, "901");
  assert.equal(corrected.body.room.room_type, "Standard Double");
  assert.equal(Number(corrected.body.room.nightly_rate_tzs), 275000);
  assert.equal(
    corrected.body.room.blocked_reason,
    "Pending real inventory verification",
  );
  const verified = await request(
    `/v1/properties/${p1}/rooms/${provisionalId}`,
    "owner_test",
    "PATCH",
    { blocked_reason: null },
  );
  assert.equal(verified.status, 200);
  assert.equal(verified.body.room.blocked_reason, null);
});
test("database rejects overlapping bookings and cross-property room references", async () => {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Dar_es_Salaam",
  }).format(new Date());
  const tomorrow = new Date(Date.parse(today) + 86400000)
    .toISOString()
    .slice(0, 10);
  const input = {
    room_id: roomId,
    guest_name: "Test Guest",
    arrival: today,
    departure: tomorrow,
    adults: 2,
    source: "direct",
    guest_locale: "sw",
  };
  assert.equal(
    (
      await request(
        `/v1/properties/${p2}/reservations`,
        "other_test",
        "POST",
        input,
      )
    ).status,
    404,
  );
  const pair = await Promise.all([
    request(`/v1/properties/${p1}/reservations`, "desk_test", "POST", input),
    request(`/v1/properties/${p1}/reservations`, "desk_test", "POST", input),
  ]);
  assert.deepEqual(pair.map((item) => item.status).sort(), [201, 409]);
  reservationId = pair.find((item) => item.status === 201).body.reservation.id;
  assert.equal(
    pair.find((item) => item.status === 409).body.error,
    "room_unavailable",
  );
});
test("check-in, role-limited payment recording and check-out are auditable", async () => {
  const path = `/v1/properties/${p1}/reservations/${reservationId}`;
  assert.equal(
    (await request(path + "/check-in", "desk_test", "POST")).body.error,
    "room_not_ready",
  );
  assert.equal(
    (
      await request(
        `/v1/properties/${p1}/rooms/${roomId}`,
        "house_test",
        "PATCH",
        { housekeeping_status: "ready" },
      )
    ).status,
    200,
  );
  const checkInTicket = await request(
    `/v1/properties/${p1}/maintenance`,
    "owner_test",
    "POST",
    { room_id: roomId, title: "Repair door lock" },
  );
  assert.equal(checkInTicket.status, 201);
  assert.equal(
    (
      await request(
        `/v1/properties/${p1}/work-orders/${checkInTicket.body.ticket.id}`,
        "owner_test",
        "PATCH",
        {
          action: "checklist",
          checklist: checkInTicket.body.ticket.checklist.map((item) => ({
            ...item,
            done: true,
          })),
        },
      )
    ).status,
    200,
  );
  assert.equal(
    (await request(path + "/check-in", "desk_test", "POST")).body.error,
    "room_not_ready",
  );
  assert.equal(
    (
      await request(
        `/v1/properties/${p1}/maintenance/${checkInTicket.body.ticket.id}`,
        "owner_test",
        "PATCH",
        { status: "resolved" },
      )
    ).status,
    200,
  );
  assert.equal(
    (await request(path + "/check-in", "desk_test", "POST")).body.error,
    "room_not_ready",
  );
  assert.equal(
    (
      await request(
        `/v1/properties/${p1}/rooms/${roomId}`,
        "house_test",
        "PATCH",
        { housekeeping_status: "ready" },
      )
    ).status,
    200,
  );
  assert.equal(
    (await request(path + "/check-in", "desk_test", "POST")).status,
    200,
  );
  assert.equal(
    (await request(path + "/check-out", "desk_test", "POST")).body.error,
    "balance_due",
  );
  assert.equal(
    (
      await request(path + "/payments", "desk_test", "POST", {
        amount_tzs: 200000,
        method: "cash",
      })
    ).status,
    403,
  );
  const paymentKey = randomUUID();
  assert.equal(
    (
      await request(
        path + "/payments",
        "finance_test",
        "POST",
        { amount_tzs: 100000, method: "cash" },
        paymentKey,
      )
    ).status,
    201,
  );
  assert.equal(
    (
      await request(
        path + "/payments",
        "finance_test",
        "POST",
        { amount_tzs: 100000, method: "cash" },
        paymentKey,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await request(path + "/payments", "finance_test", "POST", {
        amount_tzs: 100000,
        method: "cash",
      })
    ).status,
    201,
  );
  assert.equal(
    (await request(path + "/check-out", "desk_test", "POST")).status,
    200,
  );
  const folio = await request(path + "/folio", "owner_test");
  assert.equal(folio.status, 200);
  assert.equal(
    folio.body.entries.reduce(
      (sum, entry) => sum + Number(entry.amount_tzs),
      0,
    ),
    0,
  );
  const paymentForPostStayRefund = folio.body.entries.find(
    (entry) => entry.kind === "payment",
  );
  assert.equal(
    (
      await request(path + "/refunds", "finance_test", "POST", {
        payment_entry_id: paymentForPostStayRefund.id,
        amount_tzs: 50000,
        reason: "Post-stay service recovery",
        reference: "RF-POST-001",
      })
    ).status,
    201,
  );
  const afterRefund = await request(path + "/folio", "owner_test");
  assert.equal(
    afterRefund.body.entries.reduce(
      (sum, entry) => sum + Number(entry.amount_tzs),
      0,
    ),
    0,
  );
  const entryId = folio.body.entries[0].id;
  await assert.rejects(
    db.query("DELETE FROM folio_entries WHERE id = $1", [entryId]),
    /append-only/,
  );
  const actions = await db.query(
    "SELECT action FROM audit_events WHERE property_id = $1 ORDER BY created_at",
    [p1],
  );
  assert.ok(actions.rows.some((row) => row.action === "payment.recorded"));
});

const day = (offset) =>
  new Date(
    Date.parse(
      new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Africa/Dar_es_Salaam",
      }).format(new Date()),
    ) +
      offset * 86400000,
  )
    .toISOString()
    .slice(0, 10);

test("rate calendar snapshots, maintenance blocks, cancellation and refunds preserve the ledger", async () => {
  const root = `/v1/properties/${p1}`;
  const room = await request(root + "/rooms", "owner_test", "POST", {
    number: "102",
    room_type: "Suite",
    nightly_rate_tzs: 250000,
  });
  assert.equal(room.status, 201);
  const suiteId = room.body.room.id;
  const plan = await request(root + "/rates", "owner_test", "POST", {
    name: "Flexible suite",
    room_type: "Suite",
    nightly_rate_tzs: 300000,
    min_nights: 1,
    public_visible: true,
  });
  assert.equal(plan.status, 201);
  const planId = plan.body.plan.id;
  assert.equal(
    (
      await request(root + `/rates/${planId}/calendar`, "owner_test", "POST", {
        stay_date: day(6),
        nightly_rate_tzs: 350000,
      })
    ).status,
    200,
  );
  const ticket = await request(root + "/maintenance", "owner_test", "POST", {
    room_id: suiteId,
    title: "Repair shower",
    priority: "urgent",
  });
  assert.equal(ticket.status, 201);
  assert.equal(
    (
      await request(
        root + `/work-orders/${ticket.body.ticket.id}`,
        "owner_test",
        "PATCH",
        {
          action: "checklist",
          checklist: ticket.body.ticket.checklist.map((item) => ({
            ...item,
            done: true,
          })),
        },
      )
    ).status,
    200,
  );
  const input = {
    room_id: suiteId,
    rate_plan_id: planId,
    guest_name: "Synthetic Guest",
    arrival: day(5),
    departure: day(7),
    adults: 2,
    source: "direct",
    guest_locale: "en",
  };
  assert.equal(
    (await request(root + "/reservations", "desk_test", "POST", input)).body
      .error,
    "room_blocked",
  );
  assert.equal(
    (
      await request(
        root + `/maintenance/${ticket.body.ticket.id}`,
        "owner_test",
        "PATCH",
        { status: "resolved" },
      )
    ).status,
    200,
  );
  const quote = await request(
    root +
      `/quote?room_id=${suiteId}&arrival=${day(5)}&departure=${day(7)}&rate_plan_id=${planId}`,
    "desk_test",
  );
  assert.equal(quote.body.quote.total_tzs, 650000);
  const baseQuote = await request(
    root + `/quote?room_id=${suiteId}&arrival=${day(5)}&departure=${day(7)}`,
    "desk_test",
  );
  assert.equal(baseQuote.body.quote.total_tzs, 500000);
  const booked = await request(
    root + "/reservations",
    "desk_test",
    "POST",
    input,
  );
  assert.equal(booked.status, 201);
  const stay = root + `/reservations/${booked.body.reservation.id}`;
  let folio = await request(stay + "/folio", "finance_test");
  assert.equal(Number(folio.body.entries[0].amount_tzs), 650000);
  assert.equal(
    (
      await request(root + `/rates/${planId}`, "owner_test", "PATCH", {
        nightly_rate_tzs: 400000,
      })
    ).status,
    200,
  );
  folio = await request(stay + "/folio", "finance_test");
  assert.equal(Number(folio.body.entries[0].amount_tzs), 650000);
  assert.equal(
    (
      await request(stay + "/rate-adjustments", "desk_test", "POST", {
        delta_tzs: -50000,
        reason: "Manager promotion",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request(stay + "/rate-adjustments", "owner_test", "POST", {
        delta_tzs: -50000,
        reason: "Manager promotion",
      })
    ).status,
    201,
  );
  const payment = await request(stay + "/payments", "finance_test", "POST", {
    amount_tzs: 200000,
    method: "mobile_money",
    reference: "MPESA-001",
  });
  assert.equal(payment.status, 201);
  assert.equal(
    (await request(stay + "/cancel", "desk_test", "POST")).status,
    200,
  );
  const liability = await db.query(
    "SELECT SUM(amount_tzs) AS balance FROM folio_entries WHERE reservation_id=$1",
    [booked.body.reservation.id],
  );
  assert.equal(Number(liability.rows[0].balance), -200000);
  assert.equal(
    (
      await request(stay + "/refunds", "desk_test", "POST", {
        payment_entry_id: payment.body.entry.id,
        amount_tzs: 200000,
        reason: "Guest cancellation",
        reference: "RF-001",
      })
    ).status,
    403,
  );
  const refundKey = randomUUID();
  const refund = await request(
    stay + "/refunds",
    "finance_test",
    "POST",
    {
      payment_entry_id: payment.body.entry.id,
      amount_tzs: 100000,
      reason: "Guest cancellation",
      reference: "RF-001",
    },
    refundKey,
  );
  assert.equal(refund.status, 201);
  assert.equal(
    (
      await request(
        stay + "/refunds",
        "finance_test",
        "POST",
        {
          payment_entry_id: payment.body.entry.id,
          amount_tzs: 100000,
          reason: "Guest cancellation",
          reference: "RF-001",
        },
        refundKey,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await request(stay + "/refunds", "finance_test", "POST", {
        payment_entry_id: payment.body.entry.id,
        amount_tzs: 150000,
        reason: "Too much",
        reference: "RF-002",
      })
    ).body.error,
    "refund_exceeds_payment",
  );
  assert.equal(
    (
      await request(stay + "/refunds", "finance_test", "POST", {
        payment_entry_id: payment.body.entry.id,
        amount_tzs: 100000,
        reason: "Balance refund",
        reference: "RF-002",
      })
    ).status,
    201,
  );
  const balance = await db.query(
    "SELECT SUM(amount_tzs) AS balance FROM folio_entries WHERE reservation_id=$1",
    [booked.body.reservation.id],
  );
  assert.equal(Number(balance.rows[0].balance), 0);
  assert.equal(
    (
      await request(stay + "/documents", "finance_test", "POST", {
        kind: "statement",
        locale: "sw",
      })
    ).body.document.snapshot.notice.includes("Si ankara ya kodi"),
    true,
  );
  const document = (await request(stay + "/documents", "finance_test")).body
    .documents[0];
  await assert.rejects(
    db.query("DELETE FROM commercial_documents WHERE id=$1", [document.id]),
    /append-only/,
  );
});

test("reconciliation matches exact external movements and flags exceptions", async () => {
  const root = `/v1/properties/${p1}`;
  const batch = await request(
    root + "/reconciliation",
    "finance_test",
    "POST",
    {
      provider: "Test wallet settlement",
      lines: [
        { reference: "MPESA-001", method: "mobile_money", amount_tzs: 200000 },
        { reference: "RF-001", method: "mobile_money", amount_tzs: -100000 },
        { reference: "UNKNOWN", method: "mobile_money", amount_tzs: 5000 },
      ],
    },
  );
  assert.equal(batch.status, 201);
  const detail = await request(
    root + `/reconciliation/${batch.body.batch.id}`,
    "finance_test",
  );
  assert.deepEqual(detail.body.lines.map((line) => line.result).sort(), [
    "matched",
    "matched",
    "unmatched",
  ]);
  const second = await request(
    root + "/reconciliation",
    "finance_test",
    "POST",
    {
      provider: "Duplicate settlement",
      lines: [
        { reference: "MPESA-001", method: "mobile_money", amount_tzs: 200000 },
      ],
    },
  );
  const secondDetail = await request(
    root + `/reconciliation/${second.body.batch.id}`,
    "finance_test",
  );
  assert.equal(secondDetail.body.lines[0].result, "already_matched");
  const anotherStay = await request(
    root + "/reservations",
    "desk_test",
    "POST",
    {
      room_id: roomId,
      guest_name: "Ambiguous Guest",
      arrival: day(30),
      departure: day(31),
      adults: 1,
      source: "direct",
    },
  );
  assert.equal(anotherStay.status, 201);
  assert.equal(
    (
      await request(
        root + `/reservations/${anotherStay.body.reservation.id}/payments`,
        "finance_test",
        "POST",
        {
          amount_tzs: 200000,
          method: "mobile_money",
          reference: "MPESA-001",
        },
      )
    ).status,
    201,
  );
  const ambiguous = await request(
    root + "/reconciliation",
    "finance_test",
    "POST",
    {
      provider: "Ambiguous settlement",
      lines: [
        { reference: "MPESA-001", method: "mobile_money", amount_tzs: 200000 },
      ],
    },
  );
  assert.equal(ambiguous.status, 201);
  const ambiguousDetail = await request(
    root + `/reconciliation/${ambiguous.body.batch.id}`,
    "finance_test",
  );
  assert.equal(ambiguousDetail.body.lines[0].result, "ambiguous");
  assert.equal(ambiguousDetail.body.lines[0].matched_entry_id, null);
  assert.equal(
    (
      await request(
        `/v1/properties/${p2}/reconciliation/${batch.body.batch.id}`,
        "other_test",
      )
    ).status,
    404,
  );
});

test("OTA import is tenant-scoped, idempotent, and rejects room conflicts", async () => {
  const root = `/v1/properties/${p1}`;
  const row = {
    source: "booking_com",
    external_id: "OTA-001",
    room_number: "102",
    guest_name: "Imported Guest",
    guest_email: "imported@example.test",
    arrival: day(10),
    departure: day(12),
    adults: 2,
    nightly_rate_tzs: 310000,
  };
  assert.equal(
    (await request(root + "/ota-imports", "desk_test", "POST", { rows: [row] }))
      .status,
    403,
  );
  const first = await request(root + "/ota-imports", "owner_test", "POST", {
    rows: [row],
  });
  assert.equal(first.body.results[0].status, "imported");
  const second = await request(root + "/ota-imports", "owner_test", "POST", {
    rows: [row, { ...row, external_id: "OTA-002" }],
  });
  assert.deepEqual(
    second.body.results.map((item) => item.status),
    ["duplicate", "rejected"],
  );
  assert.equal(second.body.results[1].reason, "room_unavailable");
  assert.equal(
    (await request(`/v1/properties/${p2}/ota-imports`, "other_test")).body
      .imports.length,
    0,
  );
});

test("public SEO data, inquiry, staff confirmation and reports remain property-scoped", async () => {
  const root = `/v1/properties/${p1}`;
  const slug = `synthetic-${p1.slice(0, 8)}`;
  const setup = {
    slug,
    tagline_en: "A quiet stay by the sea",
    tagline_sw: "Ukaaji tulivu karibu na bahari",
    description_en:
      "A calm synthetic hotel preview in Zanzibar for testing direct inquiries.",
    description_sw:
      "Hoteli ya majaribio Zanzibar kwa kupima maombi ya moja kwa moja.",
    contact_email: "preview@example.test",
    published: true,
    booking_enabled: true,
  };
  assert.equal(
    (await request(root + "/public-site", "owner_test", "POST", setup)).status,
    200,
  );
  const publicRoot = `/v1/public/sites/${slug}`;
  const site = await request(publicRoot);
  assert.equal(site.status, 200);
  assert.equal(site.body.site.jurisdiction, "zanzibar");
  assert.equal(JSON.stringify(site.body).includes("guest_name"), false);
  const publicPort = 42000 + Math.floor(Math.random() * 10000);
  const publicBase = `http://127.0.0.1:${publicPort}`;
  const publicWeb = spawn(process.execPath, ["../public-web/src/server.js"], {
    cwd: new URL("../", import.meta.url),
    env: {
      ...process.env,
      PORT: String(publicPort),
      API_URL: url,
      PUBLIC_SITE_SLUG: slug,
      PUBLIC_ORIGIN: publicBase,
      PUBLIC_BOOKING_PROXY_TOKEN: "synthetic-test-token",
    },
    stdio: "pipe",
  });
  try {
    for (let i = 0; i < 50; i++) {
      try {
        if ((await fetch(publicBase + "/health")).ok) break;
      } catch {}
      if (publicWeb.exitCode !== null)
        throw new Error("Public web exited before readiness");
      await delay(100);
    }
    const page = await fetch(publicBase + "/sw");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Ombi lako halizuii chumba/);
    const viaWeb = await fetch(
      publicBase + `/api/availability?arrival=${day(25)}&departure=${day(27)}`,
    );
    assert.equal(viaWeb.status, 200);
    const viaOffer = (await viaWeb.json()).offers[0];
    const viaInquiry = await fetch(publicBase + "/api/inquiries", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": randomUUID(),
      },
      body: JSON.stringify({
        room_id: viaOffer.room_id,
        rate_plan_id: viaOffer.rate_plan_id,
        arrival: day(25),
        departure: day(27),
        adults: 2,
        guest_name: "Web Guest",
        guest_email: "web@example.test",
        guest_locale: "sw",
      }),
    });
    assert.equal(viaInquiry.status, 201);
  } finally {
    publicWeb.kill("SIGTERM");
    await new Promise((resolve) => publicWeb.once("exit", resolve));
  }
  const offers = await request(
    publicRoot + `/availability?arrival=${day(20)}&departure=${day(22)}`,
  );
  assert.equal(offers.status, 200);
  assert.ok(offers.body.offers.length > 0);
  const offer = offers.body.offers[0];
  for (const restriction of [
    "stop_sell",
    "closed_to_arrival",
    "closed_to_departure",
    "maximum_stay",
  ]) {
    const ruleDate = restriction === "closed_to_departure" ? day(22) : day(20);
    await db.query(
      `INSERT INTO selling_rules(property_id,rate_plan_id,stay_date,stop_sell,closed_to_arrival,closed_to_departure,min_stay,max_stay)
       VALUES($1,$2,$3,$4,$5,$6,1,$7)`,
      [
        p1,
        offer.rate_plan_id,
        ruleDate,
        restriction === "stop_sell",
        restriction === "closed_to_arrival",
        restriction === "closed_to_departure",
        restriction === "maximum_stay" ? 1 : 365,
      ],
    );
    const restricted = await request(
      publicRoot + `/availability?arrival=${day(20)}&departure=${day(22)}`,
    );
    assert.equal(
      restricted.status,
      200,
      restriction + " must not fail the whole search",
    );
    assert.ok(
      restricted.body.offers.every(
        (item) => item.rate_plan_id !== offer.rate_plan_id,
      ),
    );
    await db.query(
      "DELETE FROM selling_rules WHERE rate_plan_id=$1 AND stay_date=$2",
      [offer.rate_plan_id, ruleDate],
    );
  }
  const directPost = await fetch(url + publicRoot + "/inquiries", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": randomUUID(),
    },
    body: "{}",
  });
  assert.equal(directPost.status, 403);
  const inquiryKey = randomUUID();
  const inquiryInput = {
    room_id: offer.room_id,
    rate_plan_id: offer.rate_plan_id,
    arrival: day(20),
    departure: day(22),
    adults: 2,
    guest_name: "Public Guest",
    guest_email: "public@example.test",
    guest_locale: "sw",
  };
  const inquiry = await request(
    publicRoot + "/inquiries",
    null,
    "POST",
    inquiryInput,
    inquiryKey,
  );
  assert.equal(inquiry.status, 201);
  assert.equal(
    (
      await request(
        publicRoot + "/inquiries",
        null,
        "POST",
        inquiryInput,
        inquiryKey,
      )
    ).status,
    200,
  );
  assert.match(inquiry.body.message, /no room is held/);
  assert.equal((await request(root + "/inquiries", "other_test")).status, 404);
  assert.equal(
    (
      await request(
        root + `/inquiries/${inquiry.body.inquiry.id}/confirm`,
        "desk_test",
        "POST",
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await request(
        root + `/inquiries/${inquiry.body.inquiry.id}/confirm`,
        "desk_test",
        "POST",
      )
    ).body.error,
    "invalid_status",
  );
  const report = await request(
    root + `/reports/operations?from=${day(0)}&to=${day(30)}`,
    "finance_test",
  );
  assert.equal(report.status, 200);
  assert.ok(report.body.report.room_nights >= 4);
  assert.match(report.body.report.basis, /Excludes tax/);
  const fiscal = await request(
    root + `/reports/fiscal-export?from=${day(0)}&to=${day(30)}`,
    "finance_test",
  );
  assert.equal(fiscal.status, 200);
  assert.match(fiscal.body.notice, /not a tax invoice/);
  assert.equal(
    (
      await request(
        `/v1/properties/${p2}/reports/operations?from=${day(0)}&to=${day(30)}`,
        "other_test",
      )
    ).body.report.room_nights,
    0,
  );
});

test("reference hotel seeds once and supports scoped workspace and work-order approvals", async () => {
  const org = (
    await db.query(
      "INSERT INTO organizations(name) VALUES('Reference workspace') RETURNING id",
    )
  ).rows[0].id;
  const property = (
    await db.query(
      "INSERT INTO properties(organization_id,name,jurisdiction) VALUES($1,'The Quiet Stay','zanzibar') RETURNING id",
      [org],
    )
  ).rows[0].id;
  await db.query(
    "INSERT INTO staff_memberships(organization_id,identity_subject,role) VALUES($1,'reference_owner','owner'),($1,'reference_house','housekeeping')",
    [org],
  );
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await seedReferenceHotel(
      client,
      property,
      "reference_owner",
    );
    assert.equal(result.rooms, 16);
    assert.ok(result.reservations > 90);
    assert.deepEqual(
      await seedReferenceHotel(client, property, "reference_owner"),
      { seeded: false, already_configured: true },
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  const root = `/v1/properties/${property}`;
  const overview = await request(
    root + "/workspace?days=14",
    "reference_owner",
  );
  assert.equal(overview.status, 200);
  const w = overview.body.workspace;
  assert.equal(w.rooms.length, 16);
  assert.equal(w.daily.length, 14);
  assert.equal(w.team.length, 4);
  assert.equal(w.inquiry_count, 3);
  assert.equal(w.rooms.filter((r) => r.occupied).length, 6);
  assert.ok(w.daily.some((d) => Number(d.revenue_tzs) > 0));
  assert.equal((await request(root + "/workspace", "other_test")).status, 404);
  assert.equal(
    (await request(root + "/workspace?days=999", "reference_owner")).status,
    400,
  );
  const restricted = (await request(root + "/workspace", "reference_house"))
    .body.workspace;
  assert.equal(restricted.cash, null);
  assert.equal(restricted.inquiry_count, 0);
  assert.ok(restricted.daily.every((d) => d.revenue_tzs === null));
  assert.deepEqual(restricted.sources, []);
  // Setup is disabled everywhere unless a deployment explicitly selects this property.
  assert.equal(
    (await request(root + "/reference/setup", "reference_owner", "POST"))
      .status,
    403,
  );
  const ticket = w.tickets.find((t) => t.status === "open");
  const path = root + `/work-orders/${ticket.id}`;
  assert.equal((await request(path, "other_test")).status, 404);
  assert.equal(
    (
      await request(path, "reference_house", "PATCH", {
        action: "note",
        note: "Unauthorized modification",
      })
    ).status,
    403,
  );
  assert.equal(
    (await request(path, "reference_owner", "PATCH", { action: "resolve" }))
      .body.error,
    "work_incomplete",
  );
  const alien = (
    await db.query(
      "INSERT INTO property_team(property_id,name,role) VALUES($1,'Other technician','Maintenance') RETURNING id",
      [p2],
    )
  ).rows[0].id;
  const assignment = {
    action: "assign",
    assigned_to: alien,
    estimate_tzs: 85000,
    due_at: new Date(Date.now() + 86400000).toISOString(),
  };
  assert.equal(
    (await request(path, "reference_owner", "PATCH", assignment)).body.error,
    "assignee_not_found",
  );
  assignment.assigned_to = w.team.find((t) => t.role === "Maintenance").id;
  const assigned = await request(path, "reference_owner", "PATCH", assignment);
  assert.equal(assigned.status, 200);
  assert.equal(assigned.body.ticket.status, "in_progress");
  assert.equal(Number(assigned.body.ticket.approved_tzs), 85000);
  assert.equal(
    (
      await request(path, "reference_owner", "PATCH", {
        action: "request_extra",
        amount_tzs: 15000,
        reason: "Replacement connector",
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request(path, "reference_owner", "PATCH", {
        action: "approve_extra",
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request(path, "reference_owner", "PATCH", {
        action: "approve_extra",
      })
    ).body.error,
    "no_pending_approval",
  );
  const checklist = ticket.checklist.map((item) => ({ ...item, done: true }));
  assert.equal(
    (
      await request(path, "reference_owner", "PATCH", {
        action: "checklist",
        checklist,
      })
    ).status,
    200,
  );
  const resolved = await request(path, "reference_owner", "PATCH", {
    action: "resolve",
  });
  assert.equal(resolved.status, 200);
  assert.equal(Number(resolved.body.ticket.approved_tzs), 100000);
  assert.equal(
    (
      await db.query("SELECT housekeeping_status FROM rooms WHERE id=$1", [
        ticket.room_id,
      ])
    ).rows[0].housekeeping_status,
    "inspect",
  );
  const events = (await request(path, "reference_owner")).body.events;
  assert.ok(events.some((e) => e.action === "approve_extra"));
  assert.ok(events.some((e) => e.action === "resolve"));
  // Public reference requests cannot collect a real guest's contact address.
  const refSite = await request("/v1/public/sites/the-quiet-stay");
  assert.equal(refSite.body.site.is_reference, true);
  const arrival = new Date(Date.now() + 30 * 86400000)
    .toISOString()
    .slice(0, 10);
  const departure = new Date(Date.now() + 32 * 86400000)
    .toISOString()
    .slice(0, 10);
  const available = await request(
    `/v1/public/sites/the-quiet-stay/availability?arrival=${arrival}&departure=${departure}&adults=2`,
  );
  assert.equal(available.status, 200);
  const offer = available.body.offers[0];
  const inquiry = {
    room_id: offer.room_id,
    rate_plan_id: offer.rate_plan_id,
    arrival,
    departure,
    adults: 2,
    guest_name: "Alex Example",
    guest_email: "person@realhotel.com",
    guest_locale: "en",
  };
  assert.equal(
    (
      await request(
        "/v1/public/sites/the-quiet-stay/inquiries",
        null,
        "POST",
        inquiry,
      )
    ).body.error,
    "reference_email_required",
  );
  inquiry.guest_email = "alex@guest.example";
  assert.equal(
    (
      await request(
        "/v1/public/sites/the-quiet-stay/inquiries",
        null,
        "POST",
        inquiry,
      )
    ).status,
    201,
  );
});

async function currencyStay(rate = 250000) {
  const root = `/v1/properties/${p1}`;
  const room = await request(root + "/rooms", "owner_test", "POST", {
    number: `FX-${randomUUID().slice(0, 8)}`,
    room_type: "Currency verification",
    nightly_rate_tzs: rate,
  });
  assert.equal(room.status, 201);
  const reservation = await request(
    root + "/reservations",
    "desk_test",
    "POST",
    {
      room_id: room.body.room.id,
      guest_name: "Synthetic currency guest",
      guest_email: null,
      arrival: "2031-05-01",
      departure: "2031-05-02",
      adults: 1,
      source: "direct",
    },
  );
  assert.equal(reservation.status, 201);
  return {
    root,
    id: reservation.body.reservation.id,
    path: root + `/reservations/${reservation.body.reservation.id}`,
  };
}

test("channels enforce hotel isolation, consistent mappings and selling restrictions", async () => {
  const root = `/v1/properties/${p1}`;
  for (const sub of ["house_test", "finance_test", "desk_test"]) {
    assert.equal((await request(root + "/channels", sub)).status, 403);
  }
  assert.equal((await request(root + "/channels", "other_test")).status, 404);
  const room = await request(root + "/rooms", "owner_test", "POST", {
    number: "CH-101",
    room_type: "Channel Suite",
    nightly_rate_tzs: 200000,
  });
  assert.equal(room.status, 201);
  const plan = await request(root + "/rates", "owner_test", "POST", {
    name: "Channel Flexible",
    room_type: "Channel Suite",
    nightly_rate_tzs: 220000,
    min_nights: 2,
    public_visible: true,
  });
  assert.equal(plan.status, 201);
  const planId = plan.body.plan.id,
    remote = randomUUID(),
    remoteRoom = randomUUID(),
    remoteRate = randomUUID();
  const setup = {
    environment: "staging",
    external_property_id: remote,
    channels: ["booking_com", "airbnb"],
  };
  assert.equal(
    (await request(root + "/channels", "owner_test", "POST", setup)).status,
    200,
  );
  const initial = await request(root + "/channels", "owner_test");
  assert.equal(initial.body.live_sync_enabled, false);
  assert.equal(initial.body.credentialReady, false);
  assert.equal(
    (await request(root + "/channels/verify", "owner_test", "POST", {})).body
      .error,
    "provider_not_configured",
  );
  const mappings = {
    rooms: [{ room_type: "Channel Suite", external_room_type_id: remoteRoom }],
    rates: [{ rate_plan_id: planId, external_rate_plan_id: remoteRate }],
  };
  assert.equal(
    (await request(root + "/channels/mappings", "owner_test", "POST", mappings))
      .body.error,
    "verify_provider_first",
  );
  // Seed only the isolated CI catalog: no real provider credentials or network writes.
  await db.query(
    "UPDATE channel_connections SET status='verified',verified_at=now(),catalog=$2 WHERE property_id=$1",
    [
      p1,
      JSON.stringify({
        room_types: [{ id: remoteRoom, title: "Suite" }],
        rate_plans: [
          {
            id: remoteRate,
            title: "Flexible",
            room_type_id: remoteRoom,
            currency: "TZS",
          },
        ],
      }),
    ],
  );
  assert.equal(
    (await request(root + "/channels/mappings", "owner_test", "POST", mappings))
      .status,
    200,
  );
  const duplicate = {
    ...mappings,
    rooms: [...mappings.rooms, ...mappings.rooms],
  };
  assert.equal(
    (
      await request(
        root + "/channels/mappings",
        "owner_test",
        "POST",
        duplicate,
      )
    ).body.error,
    "duplicate_room_mapping",
  );
  const outsider = {
    ...mappings,
    rates: [{ rate_plan_id: randomUUID(), external_rate_plan_id: remoteRate }],
  };
  assert.equal(
    (await request(root + "/channels/mappings", "owner_test", "POST", outsider))
      .body.error,
    "rate_room_mapping_mismatch",
  );
  const rule = {
    rate_plan_id: planId,
    from: "2032-06-01",
    to: "2032-06-05",
    min_stay: 2,
    max_stay: 30,
    stop_sell: true,
    closed_to_arrival: false,
    closed_to_departure: false,
  };
  assert.equal(
    (
      await request(root + "/channels/rules", "owner_test", "POST", {
        ...rule,
        min_stay: 1,
      })
    ).body.error,
    "below_rate_plan_minimum",
  );
  assert.equal(
    (
      await request(
        `/v1/properties/${p2}/channels/rules`,
        "other_test",
        "POST",
        rule,
      )
    ).status,
    404,
  );
  assert.equal(
    (await request(root + "/channels/rules", "owner_test", "POST", rule)).body
      .saved_dates,
    4,
  );
  const stay = {
    room_id: room.body.room.id,
    rate_plan_id: planId,
    guest_name: "Synthetic channel guest",
    arrival: "2032-06-01",
    departure: "2032-06-04",
    adults: 1,
    source: "booking_com",
  };
  assert.equal(
    (await request(root + "/reservations", "owner_test", "POST", stay)).body
      .error,
    "stop_sell",
  );
  assert.equal(
    (
      await request(root + "/channels/rules", "owner_test", "POST", {
        ...rule,
        stop_sell: false,
      })
    ).status,
    200,
  );
  assert.equal(
    (await request(root + "/reservations", "owner_test", "POST", stay)).status,
    201,
  );
  const grid = await request(
    root + "/channels/inventory?from=2032-06-02&to=2032-06-05",
    "owner_test",
  );
  assert.equal(grid.status, 200);
  assert.equal(
    grid.body.inventory.find(
      (r) => r.room_type === "Channel Suite" && r.date === "2032-06-02",
    ).available,
    0,
  );
  assert.equal(
    grid.body.inventory.find(
      (r) => r.room_type === "Channel Suite" && r.date === "2032-06-04",
    ).available,
    1,
  );
  const report = await request(
    root + "/channels/performance?from=2032-06-02&to=2032-06-04",
    "owner_test",
  );
  assert.equal(report.status, 200);
  assert.equal(report.body.room_nights, 2);
  assert.equal(report.body.revenue_tzs, 440000);
  assert.equal(report.body.adr_tzs, 220000);
  assert.equal(
    (
      await request(
        root + "/channels/inventory?from=2032-01-01&to=2033-01-01",
        "owner_test",
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await request(root + "/channels", "owner_test", "POST", {
        ...setup,
        external_property_id: randomUUID(),
      })
    ).status,
    200,
  );
  const reset = await request(root + "/channels", "owner_test");
  assert.equal(reset.body.connection.status, "draft");
  assert.equal(reset.body.roomMappings.length, 0);
  assert.equal(reset.body.rateMappings.length, 0);
  assert.ok(reset.body.events.some((e) => e.code === "selling_rules_saved"));
  const other = await request(`/v1/properties/${p2}/channels`, "other_test");
  assert.equal(other.body.connection, null);
  assert.equal(other.body.events.length, 0);
});

test("mixed-currency payments preserve original amounts, enforce access, and replay exactly", async () => {
  const stay = await currencyStay(500000);
  const body = {
    currency: "USD",
    amount: "100.25",
    tzs_per_unit: "2500",
    method: "bank_transfer",
    reference: "FX-USD-001",
  };
  assert.equal(
    (await request(stay.path + "/payments", "desk_test", "POST", body)).status,
    403,
  );
  assert.equal(
    (await request(stay.path + "/payments", "other_test", "POST", body)).status,
    404,
  );
  assert.equal(
    (
      await request(stay.path + "/payments", "finance_test", "POST", {
        ...body,
        amount: "1.001",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request(stay.path + "/payments", "finance_test", "POST", {
        ...body,
        tzs_per_unit: undefined,
      })
    ).status,
    400,
  );
  const key = randomUUID();
  const paid = await request(
    stay.path + "/payments",
    "finance_test",
    "POST",
    body,
    key,
  );
  assert.equal(paid.status, 201);
  assert.equal(paid.body.entry.amount_tzs, "-250625");
  assert.equal(paid.body.entry.original_amount, "-100.25");
  assert.equal(paid.body.entry.settlement_currency, "USD");
  assert.equal(paid.body.entry.tzs_per_unit, "2500.000000");
  const replay = await request(
    stay.path + "/payments",
    "finance_test",
    "POST",
    body,
    key,
  );
  assert.equal(replay.status, 200);
  assert.equal(replay.body.entry.id, paid.body.entry.id);
  assert.equal(
    (
      await request(
        stay.path + "/payments",
        "finance_test",
        "POST",
        { ...body, tzs_per_unit: "2600" },
        key,
      )
    ).body.error,
    "request_key_reused",
  );
  const pounds = await request(
    stay.path + "/payments",
    "finance_test",
    "POST",
    {
      currency: "GBP",
      amount: "50.00",
      tzs_per_unit: "3200",
      method: "cash",
    },
  );
  assert.equal(pounds.status, 201);
  assert.equal(pounds.body.entry.amount_tzs, "-160000");
  assert.equal(
    (
      await request(stay.path + "/payments", "finance_test", "POST", {
        currency: "USD",
        amount: "100.00",
        tzs_per_unit: "2500",
        method: "cash",
      })
    ).body.error,
    "invalid_payment",
  );
  assert.equal(
    (
      await request(stay.path + "/payments", "finance_test", "POST", {
        amount_tzs: 89375,
        method: "cash",
      })
    ).status,
    201,
  );
  const folio = (await request(stay.path + "/folio", "finance_test")).body
    .entries;
  assert.equal(
    folio.reduce((total, entry) => total + Number(entry.amount_tzs), 0),
    0,
  );
  assert.equal(
    folio.find((entry) => entry.id === paid.body.entry.id)
      .remaining_refundable_amount,
    "100.25",
  );
  const today = new Date().toISOString().slice(0, 10);
  const nextDay = new Date(Date.parse(today) + 86400000)
    .toISOString()
    .slice(0, 10);
  const report = (
    await request(
      stay.root + `/reports/operations?from=${today}&to=${nextDay}`,
      "finance_test",
    )
  ).body.report;
  assert.ok(
    report.payment_currency_totals.some(
      (row) =>
        row.settlement_currency === "USD" &&
        Number(row.original_amount) >= 100.25,
    ),
  );
  assert.ok(
    report.payment_currency_totals.some(
      (row) =>
        row.settlement_currency === "GBP" && Number(row.original_amount) >= 50,
    ),
  );
  const exported = (
    await request(
      stay.root + `/reports/fiscal-export?from=${today}&to=${nextDay}`,
      "finance_test",
    )
  ).body.entries;
  const original = exported.find((entry) => entry.id === paid.body.entry.id);
  assert.equal(original.original_amount, "-100.25");
  assert.equal(original.settlement_currency, "USD");
});

test("foreign partial refunds retain the payment currency and fully reverse rounded TZS", async () => {
  const stay = await currencyStay();
  const paid = await request(stay.path + "/payments", "finance_test", "POST", {
    currency: "USD",
    amount: "1.01",
    tzs_per_unit: "2500.5",
    method: "cash",
  });
  const paymentId = paid.body.entry.id;
  const base = {
    payment_entry_id: paymentId,
    currency: "USD",
    amount: "0.34",
    reason: "Synthetic partial refund",
    reference: "FX-R1",
  };
  assert.equal(
    (
      await request(stay.path + "/refunds", "finance_test", "POST", {
        ...base,
        currency: "GBP",
      })
    ).body.error,
    "refund_currency_mismatch",
  );
  assert.equal(
    (
      await request(stay.path + "/refunds", "finance_test", "POST", {
        ...base,
        tzs_per_unit: "3000",
      })
    ).body.error,
    "refund_rate_mismatch",
  );
  const key = randomUUID();
  const first = await request(
    stay.path + "/refunds",
    "finance_test",
    "POST",
    base,
    key,
  );
  assert.equal(first.status, 201);
  assert.equal(first.body.entry.amount_tzs, "850");
  assert.equal(first.body.entry.tzs_per_unit, "2500.500000");
  const replay = await request(
    stay.path + "/refunds",
    "finance_test",
    "POST",
    base,
    key,
  );
  assert.equal(replay.status, 200);
  assert.equal(replay.body.entry.id, first.body.entry.id);
  const concurrent = await Promise.all([
    request(stay.path + "/refunds", "finance_test", "POST", {
      ...base,
      amount: "0.67",
      reference: "FX-R2",
    }),
    request(stay.path + "/refunds", "finance_test", "POST", {
      ...base,
      amount: "0.67",
      reference: "FX-R3",
    }),
  ]);
  assert.deepEqual(
    concurrent.map((result) => result.status).sort(),
    [201, 409],
  );
  assert.equal(
    concurrent.find((result) => result.status === 201).body.entry.amount_tzs,
    "1676",
  );
  const entries = (await request(stay.path + "/folio", "finance_test")).body
    .entries;
  assert.equal(
    entries
      .filter((entry) => entry.kind === "refund")
      .reduce((total, entry) => total + Number(entry.amount_tzs), 0),
    2526,
  );
  assert.equal(
    entries.find((entry) => entry.id === paymentId).remaining_refundable_amount,
    "0.00",
  );
  assert.equal(
    (
      await request(stay.path + "/refunds", "finance_test", "POST", {
        ...base,
        amount: "0.01",
      })
    ).body.error,
    "refund_exceeds_payment",
  );
});

test("invoices snapshot chosen currency, reconcile rounding, and remain unchanged after later payments", async () => {
  const stay = await currencyStay(10001);
  assert.equal(
    (
      await request(stay.path + "/payments", "finance_test", "POST", {
        amount_tzs: 5000,
        method: "cash",
      })
    ).status,
    201,
  );
  const body = {
    kind: "invoice",
    locale: "en",
    currency: "GBP",
    tzs_per_unit: "3200",
  };
  assert.equal(
    (await request(stay.path + "/documents", "desk_test", "POST", body)).status,
    403,
  );
  assert.equal(
    (await request(stay.path + "/documents", "other_test", "POST", body))
      .status,
    404,
  );
  assert.equal(
    (
      await request(stay.path + "/documents", "finance_test", "POST", {
        ...body,
        tzs_per_unit: "0",
      })
    ).status,
    400,
  );
  const key = randomUUID();
  const result = await request(
    stay.path + "/documents",
    "finance_test",
    "POST",
    body,
    key,
  );
  assert.equal(result.status, 201);
  const invoice = result.body.document;
  assert.equal(invoice.snapshot.currency, "GBP");
  assert.equal(invoice.snapshot.tzs_per_unit, "3200.000000");
  assert.equal(invoice.snapshot.balance_tzs, "5001");
  assert.equal(invoice.snapshot.balance_document, "1.56");
  assert.ok(
    invoice.snapshot.entries.some(
      (entry) =>
        entry.id === "currency-rounding" && entry.amount_document === "-0.01",
    ),
  );
  const printedCents = invoice.snapshot.entries.reduce(
    (total, entry) => total + Math.round(Number(entry.amount_document) * 100),
    0,
  );
  assert.equal(printedCents, 156);
  await request(stay.path + "/payments", "finance_test", "POST", {
    currency: "USD",
    amount: "0.40",
    tzs_per_unit: "2500",
    method: "cash",
  });
  const replay = await request(
    stay.path + "/documents",
    "finance_test",
    "POST",
    body,
    key,
  );
  assert.equal(replay.body.document.id, invoice.id);
  assert.deepEqual(replay.body.document.snapshot, invoice.snapshot);
  assert.equal(
    (
      await request(
        stay.path + "/documents",
        "finance_test",
        "POST",
        { ...body, tzs_per_unit: "3300" },
        key,
      )
    ).body.error,
    "request_key_reused",
  );
  for (const currency of ["USD", "TZS"]) {
    const document = await request(
      stay.path + "/documents",
      "finance_test",
      "POST",
      {
        kind: "pro_forma",
        locale: "sw",
        currency,
        ...(currency === "USD" ? { tzs_per_unit: "2500" } : {}),
      },
    );
    assert.equal(document.status, 201);
    assert.equal(document.body.document.snapshot.currency, currency);
  }
  await assert.rejects(
    db.query("UPDATE commercial_documents SET snapshot='{}' WHERE id=$1", [
      invoice.id,
    ]),
    /append-only/,
  );
  const stored = (
    await request(stay.path + "/documents", "finance_test")
  ).body.documents.find((document) => document.id === invoice.id);
  assert.deepEqual(stored.snapshot, invoice.snapshot);
});

test("reconciliation matches original currency and amount rather than confusing equal TZS values", async () => {
  const stay = await currencyStay();
  const reference = `FX-MATCH-${randomUUID().slice(0, 8)}`;
  const usd = await request(stay.path + "/payments", "finance_test", "POST", {
    currency: "USD",
    amount: "2.00",
    tzs_per_unit: "2500",
    method: "bank_transfer",
    reference,
  });
  await request(stay.path + "/payments", "finance_test", "POST", {
    amount_tzs: 5000,
    method: "bank_transfer",
    reference,
  });
  const refunded = await request(
    stay.path + "/refunds",
    "finance_test",
    "POST",
    {
      payment_entry_id: usd.body.entry.id,
      currency: "USD",
      amount: "1.00",
      reason: "Synthetic reconciliation refund",
      reference: reference + "-R",
    },
  );
  assert.equal(refunded.status, 201);
  const batch = await request(
    stay.root + "/reconciliation",
    "finance_test",
    "POST",
    {
      provider: "FX statement",
      lines: [
        {
          reference,
          method: "bank_transfer",
          currency: "USD",
          amount: "2.00",
          tzs_per_unit: "2500",
        },
        {
          reference: reference + "-R",
          method: "bank_transfer",
          currency: "USD",
          amount: "-1.00",
          tzs_per_unit: "2600",
        },
        {
          reference,
          method: "bank_transfer",
          currency: "GBP",
          amount: "2.00",
          tzs_per_unit: "3200",
        },
      ],
    },
  );
  assert.equal(batch.status, 201);
  const lines = (
    await request(
      stay.root + `/reconciliation/${batch.body.batch.id}`,
      "finance_test",
    )
  ).body.lines;
  assert.equal(lines.filter((line) => line.result === "matched").length, 2);
  assert.equal(
    lines.find((line) => line.matched_entry_id === usd.body.entry.id)
      .settlement_currency,
    "USD",
  );
  assert.equal(
    lines.find((line) => line.matched_entry_id === refunded.body.entry.id)
      .amount_tzs,
    "-2500",
  );
  assert.equal(
    lines.find((line) => line.settlement_currency === "GBP").result,
    "unmatched",
  );
});

test("channel sync and provider payment controls retain tenant and role boundaries", async () => {
  const sync = `/v1/properties/${p1}/channel-sync`;
  assert.equal((await request(sync, "house_test")).status, 403);
  assert.equal((await request(sync, "other_test")).status, 404);
  assert.equal((await request(sync, "owner_test")).status, 200);
  assert.equal(
    (await request(`/v1/properties/${p1}/channel-payments`, "house_test"))
      .status,
    403,
  );
  assert.equal(
    (await request(`/v1/properties/${p1}/channel-payments`, "finance_test"))
      .status,
    200,
  );
  assert.equal(
    (
      await request(
        `/v1/properties/${p1}/channel-payments/charge`,
        "owner_test",
        "POST",
        { amount: "10" },
      )
    ).status,
    409,
  );
});

test("setup enquiries are idempotent, private and never grant hotel access", async () => {
  const path = "/v1/public/setup-requests";
  const key = randomUUID(),
    body = {
      contact_name: "Setup Test",
      email: `${randomUUID()}@example.test`,
      hotel_name: "Independent New Hotel",
      location: "Paje, Zanzibar",
      room_count: 16,
      property_count: 1,
      plan: "growth",
      locale: "en",
      contact_consent: true,
    };
  const before = (
    await db.query("SELECT count(*)::int AS n FROM organizations")
  ).rows[0].n;
  const denied = await fetch(url + path, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": key },
    body: JSON.stringify(body),
  });
  assert.equal(denied.status, 403);
  const [one, two] = await Promise.all([
    request(path, undefined, "POST", body, key),
    request(path, undefined, "POST", body, key),
  ]);
  assert.deepEqual([one.status, two.status].sort(), [200, 201]);
  assert.equal(one.body.request.id, two.body.request.id);
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM organizations")).rows[0].n,
    before,
  );
  assert.equal(
    (
      await request(
        path,
        undefined,
        "POST",
        { ...body, hotel_name: "Changed" },
        key,
      )
    ).status,
    409,
  );
  assert.equal(
    (await request(path, undefined, "POST", { ...body, plan: "essential" }))
      .status,
    400,
  );
  assert.equal(
    (
      await request(path, undefined, "POST", {
        ...body,
        contact_consent: false,
      })
    ).status,
    400,
  );
  assert.equal(
    (await request(path, undefined, "POST", { ...body, website: "spam" }))
      .status,
    400,
  );
  assert.equal(
    (
      await request(path, undefined, "POST", {
        ...body,
        room_count: 1,
        property_count: 2,
      })
    ).status,
    400,
  );
  assert.equal((await request(path, "owner_test")).status, 404);
  assert.equal(
    (await request(path + "/" + one.body.request.id, "other_test")).status,
    404,
  );
  for (let i = 0; i < 2; i++)
    assert.equal((await request(path, undefined, "POST", body)).status, 201);
  assert.equal((await request(path, undefined, "POST", body)).status, 429);
  assert.equal((await request(path, undefined, "POST", body, key)).status, 200);
});

test("assisted onboarding never merges unrelated clients by organization name", async () => {
  const name = "New client " + randomUUID();
  const run = async (overrides) =>
    new Promise((resolve) => {
      const child = spawn(process.execPath, ["src/bootstrap.js"], {
        cwd: new URL("../", import.meta.url),
        env: {
          ...process.env,
          BOOTSTRAP_ORGANIZATION: name,
          BOOTSTRAP_PROPERTY: "First hotel",
          BOOTSTRAP_JURISDICTION: "zanzibar",
          BOOTSTRAP_OWNER_SUBJECT: "user_clientA",
          ...overrides,
        },
        stdio: "pipe",
      });
      let output = "";
      child.stdout.on("data", (chunk) => (output += chunk));
      child.on("exit", (code) => resolve({ code, output }));
    });
  const first = await run({});
  assert.equal(first.code, 0);
  const organizationId = JSON.parse(first.output).organization_id;
  const collision = await run({ BOOTSTRAP_OWNER_SUBJECT: "user_clientB" });
  assert.notEqual(collision.code, 0);
  const wrongOwner = await run({
    BOOTSTRAP_ORGANIZATION_ID: organizationId,
    BOOTSTRAP_OWNER_SUBJECT: "user_clientB",
    BOOTSTRAP_PROPERTY: "Second hotel",
  });
  assert.notEqual(wrongOwner.code, 0);
  const legitimate = await run({
    BOOTSTRAP_ORGANIZATION_ID: organizationId,
    BOOTSTRAP_PROPERTY: "Second hotel",
  });
  assert.equal(legitimate.code, 0);
  assert.equal(JSON.parse(legitimate.output).organization_id, organizationId);
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int AS n FROM staff_memberships WHERE organization_id=$1 AND identity_subject='user_clientB'",
        [organizationId],
      )
    ).rows[0].n,
    0,
  );
});
