import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createChannelSync, ariValues } from "../src/channel-sync.js";
import { createChannelPayments } from "../src/channel-payments.js";
import { saveRevision } from "../src/channel-intake.js";
import { ChannelProviderError } from "../src/channex.js";
if (!/karibu_ops_test_/.test(process.env.DATABASE_URL || ""))
  throw new Error("Isolated test database required");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let c,
  room,
  plan,
  remoteRoom = randomUUID(),
  remotePlan = randomUUID();
const arrival = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
const departure = new Date(Date.parse(arrival) + 2 * 86400000)
  .toISOString()
  .slice(0, 10);
async function tx(fn) {
  const d = await pool.connect();
  try {
    await d.query("BEGIN");
    const r = await fn(d);
    await d.query("COMMIT");
    return r;
  } catch (e) {
    await d.query("ROLLBACK");
    throw e;
  } finally {
    d.release();
  }
}
const fixture = (
  bookingId = randomUUID(),
  status = "new",
  time = "2026-10-06T10:00:00Z",
) => ({
  id: randomUUID(),
  attributes: {
    property_id: c.external_property_id,
    booking_id: bookingId,
    status,
    inserted_at: time,
    unique_id: "TEST-" + bookingId,
    currency: "TZS",
    amount: "500000.00",
    ota_name: "Offline",
    customer: { name: "Synthetic Guest" },
    rooms: [
      {
        room_type_id: remoteRoom,
        rate_plan_id: remotePlan,
        checkin_date: arrival,
        checkout_date: departure,
        occupancy: { adults: 2 },
        amount: "500000.00",
        days: {
          [arrival]: "250000.00",
          [new Date(Date.parse(arrival) + 86400000).toISOString().slice(0, 10)]:
            "250000.00",
        },
      },
    ],
  },
});
before(async () => {
  const org = (
    await pool.query(
      "INSERT INTO organizations(name) VALUES($1) RETURNING id",
      ["Channel CI " + randomUUID()],
    )
  ).rows[0].id;
  const pid = (
    await pool.query(
      "INSERT INTO properties(organization_id,name,jurisdiction,is_reference) VALUES($1,'Sync CI','zanzibar',true) RETURNING id",
      [org],
    )
  ).rows[0].id;
  room = (
    await pool.query(
      "INSERT INTO rooms(property_id,number,room_type,nightly_rate_tzs) VALUES($1,'101','Double',250000) RETURNING *",
      [pid],
    )
  ).rows[0];
  plan = (
    await pool.query(
      "INSERT INTO rate_plans(property_id,name,room_type,nightly_rate_tzs) VALUES($1,'Flexible','Double',250000) RETURNING *",
      [pid],
    )
  ).rows[0];
  c = (
    await pool.query(
      "INSERT INTO channel_connections(property_id,external_property_id,status,verified_at,sync_enabled,last_feed_at,last_full_sync_at) VALUES($1,$2,'verified',now(),true,now(),now()) RETURNING *",
      [pid, randomUUID()],
    )
  ).rows[0];
  await pool.query(
    "INSERT INTO channel_room_mappings(connection_id,room_type,external_room_type_id) VALUES($1,$2,$3)",
    [c.id, "Double", remoteRoom],
  );
  await pool.query(
    "INSERT INTO channel_rate_mappings(connection_id,property_id,rate_plan_id,external_rate_plan_id) VALUES($1,$2,$3,$4)",
    [c.id, pid, plan.id, remotePlan],
  );
  process.env.CHANNEX_BINDINGS_JSON = JSON.stringify({
    [pid]: {
      apiKey: "synthetic",
      propertyId: c.external_property_id,
      environment: "staging",
      webhookSecret: "x".repeat(48),
    },
  });
});
after(() => pool.end());
test("durable booking lifecycle, mapping conflict, immutable accounting and delta triggers", async () => {
  const row = fixture();
  await tx((db) => saveRevision(db, c, row));
  await tx((db) => saveRevision(db, c, row));
  let b = (
    await pool.query("SELECT * FROM channel_bookings WHERE booking_id=$1", [
      row.attributes.booking_id,
    ])
  ).rows[0];
  assert.equal(b.state, "imported");
  assert.equal(
    (
      await pool.query(
        "SELECT * FROM channel_booking_rooms WHERE channel_booking_id=$1",
        [b.id],
      )
    ).rowCount,
    1,
  );
  assert.ok(
    (
      await pool.query(
        "SELECT 1 FROM channel_jobs WHERE connection_id=$1 AND kind='availability' AND status='queued'",
        [c.id],
      )
    ).rowCount,
  );
  const deltaJobs = (
    await pool.query(
      "SELECT kind,from_date::text,to_date::text FROM channel_jobs WHERE connection_id=$1 AND status='queued'",
      [c.id],
    )
  ).rows;
  assert.deepEqual(
    deltaJobs.map((j) => j.kind),
    ["availability"],
  );
  assert.equal(deltaJobs[0].from_date, arrival);
  assert.equal(deltaJobs[0].to_date, departure);
  const modified = fixture(
    row.attributes.booking_id,
    "modified",
    "2026-10-06T11:00:00Z",
  );
  await tx((db) => saveRevision(db, c, modified));
  assert.equal(
    (
      await pool.query(
        "SELECT * FROM channel_booking_rooms WHERE channel_booking_id=$1 AND active",
        [b.id],
      )
    ).rowCount,
    1,
  );
  assert.equal(
    (
      await pool.query(
        "SELECT * FROM channel_booking_rooms WHERE channel_booking_id=$1",
        [b.id],
      )
    ).rowCount,
    2,
  );
  const net = (
    await pool.query(
      "SELECT sum(f.amount_tzs) amount FROM folio_entries f JOIN channel_booking_rooms l ON l.reservation_id=f.reservation_id WHERE l.channel_booking_id=$1",
      [b.id],
    )
  ).rows[0];
  assert.equal(Number(net.amount), 500000);
  const conflict = fixture();
  await tx((db) => saveRevision(db, c, conflict));
  const attention = (
    await pool.query("SELECT * FROM channel_bookings WHERE booking_id=$1", [
      conflict.attributes.booking_id,
    ])
  ).rows[0];
  assert.equal(attention.state, "needs_attention");
  assert.equal(attention.issue, "booking_room_conflict");
  const values = await ariValues(pool, c, {
    kind: "availability",
    from_date: arrival,
    to_date: departure,
  });
  assert.ok(values.every((v) => v.availability === 0));
  await tx((db) =>
    saveRevision(
      db,
      c,
      fixture(row.attributes.booking_id, "cancelled", "2026-10-06T12:00:00Z"),
    ),
  );
  await tx((db) => saveRevision(db, c, row)); // An old webhook cannot resurrect a cancelled booking.
  b = (await pool.query("SELECT * FROM channel_bookings WHERE id=$1", [b.id]))
    .rows[0];
  assert.equal(b.state, "cancelled");
  await tx((db) => saveRevision(db, c, conflict));
  assert.equal(
    (
      await pool.query("SELECT state FROM channel_bookings WHERE id=$1", [
        attention.id,
      ])
    ).rows[0].state,
    "imported",
  );
  const jobs = (
    await pool.query(
      "SELECT * FROM channel_jobs WHERE connection_id=$1 AND status='queued'",
      [c.id],
    )
  ).rows;
  assert.equal(jobs.filter((j) => j.kind === "availability").length, 1);
});
test("rollback does not enqueue phantom inventory changes; 500-day initial sync contains one value per day", async () => {
  const before = (
    await pool.query(
      "SELECT count(*) n FROM channel_jobs WHERE connection_id=$1",
      [c.id],
    )
  ).rows[0].n;
  await assert.rejects(
    tx(async (db) => {
      await db.query(
        "UPDATE rooms SET blocked_reason='test rollback' WHERE id=$1",
        [room.id],
      );
      throw new Error("rollback");
    }),
  );
  assert.equal(
    (
      await pool.query(
        "SELECT count(*) n FROM channel_jobs WHERE connection_id=$1",
        [c.id],
      )
    ).rows[0].n,
    before,
  );
  const today = new Date().toISOString().slice(0, 10),
    to = new Date(Date.parse(today) + 500 * 86400000)
      .toISOString()
      .slice(0, 10);
  const values = await ariValues(pool, c, {
    kind: "restrictions",
    from_date: today,
    to_date: to,
  });
  assert.equal(values.length, 500);
  assert.ok(values.every((v) => typeof v.rate === "string"));
});
test("worker saves before acknowledgement, retries rate limiting and records task evidence", async () => {
  await pool.query(
    "UPDATE channel_jobs SET status='succeeded' WHERE connection_id=$1",
    [c.id],
  );
  const row = fixture(randomUUID(), "cancelled", "2026-10-06T13:00:00Z");
  let acked = false;
  const provider = {
    feed: async () => [row],
    acknowledge: async (rid) => {
      assert.equal(
        (
          await pool.query(
            "SELECT 1 FROM channel_revisions WHERE revision_id=$1",
            [rid],
          )
        ).rowCount,
        1,
      );
      acked = true;
    },
  };
  const sync = createChannelSync({ pool, providerFactory: () => provider });
  await pool.query(
    "INSERT INTO channel_jobs(connection_id,kind) VALUES($1,'feed')",
    [c.id],
  );
  await pool.query(
    "UPDATE channel_connections SET next_dispatch_at=now() WHERE id=$1",
    [c.id],
  );
  await sync.tick();
  assert.ok(acked);
  await pool.query(
    "UPDATE channel_jobs SET status='succeeded' WHERE connection_id=$1 AND status='queued'",
    [c.id],
  );
  await pool.query(
    "INSERT INTO channel_jobs(connection_id,kind,from_date,to_date) VALUES($1,'availability',$2,$3)",
    [c.id, arrival, departure],
  );
  provider.publish = async () => {
    throw new ChannelProviderError("provider_rate_limited", true);
  };
  await pool.query(
    "UPDATE channel_connections SET next_dispatch_at=now() WHERE id=$1",
    [c.id],
  );
  await sync.tick();
  const queued = (
    await pool.query(
      "SELECT * FROM channel_jobs WHERE connection_id=$1 AND status='queued'",
      [c.id],
    )
  ).rows[0];
  assert.equal(queued.attempts, 1);
  assert.ok(Date.parse(queued.available_at) > Date.now());
  const task = randomUUID();
  provider.publish = async () => [task];
  await pool.query("UPDATE channel_jobs SET available_at=now() WHERE id=$1", [
    queued.id,
  ]);
  await pool.query(
    "UPDATE channel_connections SET next_dispatch_at=now() WHERE id=$1",
    [c.id],
  );
  await sync.tick();
  const done = (
    await pool.query("SELECT * FROM channel_jobs WHERE id=$1", [queued.id])
  ).rows[0];
  assert.equal(done.status, "succeeded");
  assert.deepEqual(done.task_ids, [task]);
  await sync.stop();
});
test("webhook rejects forgery and cross-property payloads, deduplicates valid signals", async () => {
  class ApiError extends Error {
    constructor(status, code) {
      super(code);
      this.status = status;
    }
  }
  const sync = createChannelSync({
    pool,
    id: (v) => v,
    assert: (v, c) => {
      if (!v) throw new ApiError(400, c);
    },
    ApiError,
    json: async (req) => req.body,
    send: (res, status, body) => ({ status, body }),
  });
  const url = new URL("https://api.example.com/v1/webhooks/channex/" + c.id);
  const req = {
    method: "POST",
    headers: { "x-channex-webhook-secret": "wrong" },
    body: {
      property_id: c.external_property_id,
      event: "booking",
      timestamp: new Date().toISOString(),
    },
  };
  await assert.rejects(sync.webhook(req, {}, url), { status: 401 });
  req.headers["x-channex-webhook-secret"] = "x".repeat(48);
  assert.equal((await sync.webhook(req, {}, url)).status, 200);
  assert.equal((await sync.webhook(req, {}, url)).status, 200);
  assert.equal(
    (
      await pool.query(
        "SELECT * FROM channel_webhook_receipts WHERE connection_id=$1",
        [c.id],
      )
    ).rowCount,
    1,
  );
  req.body.property_id = randomUUID();
  await assert.rejects(sync.webhook(req, {}, url), /property_mismatch/);
});

test("merchant payments require verified outcomes, preserve ledger idempotency and hold unknown results", async () => {
  const b = (
    await pool.query(
      "SELECT * FROM channel_bookings WHERE connection_id=$1 AND state='imported' LIMIT 1",
      [c.id],
    )
  ).rows[0];
  const bindings = JSON.parse(process.env.CHANNEX_BINDINGS_JSON);
  bindings[c.property_id].paymentsEnabled = true;
  bindings[c.property_id].paymentProviderId = randomUUID();
  process.env.CHANNEX_BINDINGS_JSON = JSON.stringify(bindings);
  class ApiError extends Error {
    constructor(status, code) {
      super(code);
      this.status = status;
    }
  }
  const assertion = (v, code = "invalid") => {
    if (!v) throw new ApiError(400, code);
  };
  let calls = 0,
    fail = false;
  const remotePayment = randomUUID();
  const provider = {
    payment: async (kind, bookingId, payload) => {
      calls++;
      if (fail) throw new ChannelProviderError("provider_unreachable", true);
      return {
        id: remotePayment,
        currency: "TZS",
        status: kind === "charge" ? "charged" : "refunded",
        transactions: [
          {
            id: randomUUID(),
            type: kind,
            currency: "TZS",
            amount: payload.amount,
            inserted_at: new Date().toISOString(),
          },
        ],
      };
    },
  };
  const handle = createChannelPayments({
    pool,
    tx,
    access: async () => {},
    send: (_res, status, body) => ({ status, body }),
    json: async (r) => r.body,
    id: (v) => v,
    assert: assertion,
    choice: (v, options) => {
      assertion(options.includes(v));
      return v;
    },
    amount: (v) => {
      assertion(Number.isSafeInteger(v) && v > 0);
      return v;
    },
    ApiError,
    providerFactory: () => provider,
  });
  const request = {
    method: "POST",
    headers: { "idempotency-key": randomUUID() },
    body: {
      booking_id: b.id,
      amount: "100000",
      currency: "TZS",
      reason: "Synthetic CI payment",
    },
  };
  const path = [
    "v1",
    "properties",
    c.property_id,
    "channel-payments",
    "charge",
  ];
  const charge = (await handle(request, {}, path, c.property_id, "owner-test"))
    .body.operation;
  assert.equal(charge.status, "succeeded");
  assert.ok(charge.ledger_entry_id);
  const replay = (await handle(request, {}, path, c.property_id, "owner-test"))
    .body.operation;
  assert.equal(replay.id, charge.id);
  assert.equal(calls, 1);
  request.headers["idempotency-key"] = randomUUID();
  request.body = {
    payment_id: charge.id,
    amount: "40000",
    reason: "Synthetic partial refund",
  };
  path[4] = "refund";
  const refund = (await handle(request, {}, path, c.property_id, "owner-test"))
    .body.operation;
  assert.equal(refund.status, "succeeded");
  assert.equal(
    (
      await pool.query("SELECT amount_tzs FROM folio_entries WHERE id=$1", [
        refund.ledger_entry_id,
      ])
    ).rows[0].amount_tzs,
    "40000",
  );
  request.headers["idempotency-key"] = randomUUID();
  request.body.amount = "70000";
  await assert.rejects(
    handle(request, {}, path, c.property_id, "owner-test"),
    /refund_exceeds_payment/,
  );
  assert.equal(calls, 2);
  fail = true;
  request.headers["idempotency-key"] = randomUUID();
  request.body = {
    booking_id: b.id,
    amount: "10000",
    currency: "TZS",
    reason: "Synthetic unknown outcome",
  };
  path[4] = "charge";
  const unknown = (await handle(request, {}, path, c.property_id, "owner-test"))
    .body.operation;
  assert.equal(unknown.status, "uncertain");
  assert.equal(unknown.ledger_entry_id, null);
  await handle(request, {}, path, c.property_id, "owner-test");
  assert.equal(calls, 3);
  request.headers["idempotency-key"] = randomUUID();
  await assert.rejects(
    handle(request, {}, path, c.property_id, "owner-test"),
    /payment_pending_review/,
  );
  assert.equal(calls, 3);
});

test("restarts recover inventory; guest-message throttling retries but ambiguous sends do not", async () => {
  await pool.query(
    "UPDATE channel_jobs SET status='succeeded' WHERE connection_id=$1 AND status IN ('queued','running')",
    [c.id],
  );
  const interrupted = (
    await pool.query(
      "INSERT INTO channel_jobs(connection_id,kind,status,started_at,from_date,to_date) VALUES($1,'availability','running',now()-interval '10 minutes',$2,$3) RETURNING id",
      [c.id, arrival, departure],
    )
  ).rows[0];
  const provider = { publish: async () => [randomUUID()] };
  const sync = createChannelSync({ pool, providerFactory: () => provider });
  await sync.tick();
  assert.equal(
    (
      await pool.query("SELECT status FROM channel_jobs WHERE id=$1", [
        interrupted.id,
      ])
    ).rows[0].status,
    "failed",
  );
  assert.equal(
    (
      await pool.query(
        "SELECT 1 FROM channel_jobs WHERE connection_id=$1 AND kind='availability' AND status='queued'",
        [c.id],
      )
    ).rowCount,
    1,
  );
  await pool.query(
    "UPDATE channel_jobs SET status='succeeded' WHERE connection_id=$1 AND status='queued'",
    [c.id],
  );
  const t = (
    await pool.query(
      "INSERT INTO channel_threads(connection_id,external_id,title,provider) VALUES($1,$2,'Synthetic thread','Offline') RETURNING id",
      [c.id, randomUUID()],
    )
  ).rows[0];
  const message = (
    await pool.query(
      "INSERT INTO channel_messages(thread_id,direction,body,status) VALUES($1,'property','Synthetic test','queued') RETURNING id",
      [t.id],
    )
  ).rows[0];
  const job = (
    await pool.query(
      "INSERT INTO channel_jobs(connection_id,kind,payload) VALUES($1,'send_message',$2) RETURNING id",
      [c.id, { thread_id: t.id, message_id: message.id }],
    )
  ).rows[0];
  const bindings = JSON.parse(process.env.CHANNEX_BINDINGS_JSON);
  bindings[c.property_id].messagesEnabled = true;
  process.env.CHANNEX_BINDINGS_JSON = JSON.stringify(bindings);
  provider.sendMessage = async () => {
    throw new ChannelProviderError("provider_rate_limited", true);
  };
  await pool.query(
    "UPDATE channel_connections SET next_dispatch_at=now() WHERE id=$1",
    [c.id],
  );
  await sync.tick();
  assert.equal(
    (await pool.query("SELECT status FROM channel_jobs WHERE id=$1", [job.id]))
      .rows[0].status,
    "queued",
  );
  provider.sendMessage = async () => {
    throw new ChannelProviderError("provider_unreachable", true);
  };
  await pool.query("UPDATE channel_jobs SET available_at=now() WHERE id=$1", [
    job.id,
  ]);
  await pool.query(
    "UPDATE channel_connections SET next_dispatch_at=now() WHERE id=$1",
    [c.id],
  );
  await sync.tick();
  assert.equal(
    (await pool.query("SELECT status FROM channel_jobs WHERE id=$1", [job.id]))
      .rows[0].status,
    "uncertain",
  );
  assert.equal(
    (
      await pool.query("SELECT status FROM channel_messages WHERE id=$1", [
        message.id,
      ])
    ).rows[0].status,
    "uncertain",
  );
  await sync.stop();
});

// Frequent recovery polls must not erase health metrics or hide an older review item.
test("health totals survive the delivery history window", async () => {
  await pool.query(
    "UPDATE channel_jobs SET status='succeeded',completed_at=now() WHERE connection_id=$1",
    [c.id],
  );
  await pool.query(
    "INSERT INTO channel_jobs(connection_id,kind,status,completed_at,created_at) VALUES($1,'availability','succeeded',now()-interval '1 day',now()-interval '1 day')",
    [c.id],
  );
  await pool.query(
    "INSERT INTO channel_jobs(connection_id,kind,status,completed_at) SELECT $1,'feed','succeeded',now() FROM generate_series(1,60)",
    [c.id],
  );
  const sync = createChannelSync({
    pool,
    access: async () => {},
    send: (res, status, body) => ({ status, body }),
  });
  const url = new URL(
    `https://example.com/v1/properties/${c.property_id}/channel-sync`,
  );
  const result = await sync.handle(
    { method: "GET" },
    {},
    url,
    url.pathname.split("/").filter(Boolean),
    c.property_id,
    "test",
  );
  assert.equal(result.body.jobs.length, 50);
  assert.ok(result.body.last_ari_at);
  assert.equal(result.body.waiting_count, 0);
  assert.equal(typeof result.body.attention_count, "number");
});
