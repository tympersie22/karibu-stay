import { createHash, timingSafeEqual } from "node:crypto";
import { bindingFor, createChannex, ChannelProviderError } from "./channex.js";
import { inventoryGrid } from "./channel-domain.js";
import { saveRevision } from "./channel-intake.js";

const add = (d, n) =>
  new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
export const retryDelay = (attempts) =>
  Math.min(3600, 15 * 2 ** Math.min(attempts, 8));
export function validWebhookSecret(provided, expected) {
  if (
    typeof provided !== "string" ||
    typeof expected !== "string" ||
    expected.length < 32
  )
    return false;
  const a = Buffer.from(provided),
    b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
async function transaction(pool, work) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
export async function ariValues(db, c, job) {
  const property = (
    await db.query("SELECT time_zone FROM properties WHERE id=$1", [
      c.property_id,
    ])
  ).rows[0];
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: property.time_zone,
  }).format(new Date());
  const from = job.from_date < today ? today : job.from_date;
  const to = job.to_date > add(today, 500) ? add(today, 500) : job.to_date;
  if (!from || !to || from >= to) return [];
  const pending =
    (
      await db.query(
        "SELECT 1 FROM channel_bookings WHERE connection_id=$1 AND state='needs_attention' LIMIT 1",
        [c.id],
      )
    ).rowCount > 0;
  const rms = (
    await db.query(
      "SELECT * FROM channel_room_mappings WHERE connection_id=$1",
      [c.id],
    )
  ).rows;
  if (job.kind === "availability") {
    const rooms = (
      await db.query(
        `SELECT r.id,r.room_type,r.blocked_reason,EXISTS(SELECT 1 FROM maintenance_tickets m WHERE m.room_id=r.id AND m.status<>'resolved') AS maintenance_open FROM rooms r WHERE property_id=$1`,
        [c.property_id],
      )
    ).rows;
    const stays = (
      await db.query(
        "SELECT room_id,arrival::text,departure::text,status FROM reservations WHERE property_id=$1 AND status<>'cancelled' AND arrival<$3 AND departure>$2",
        [c.property_id, from, to],
      )
    ).rows;
    const grid = [];
    for (let start = from; start < to; start = add(start, 366))
      grid.push(
        ...inventoryGrid(
          rooms,
          stays,
          start,
          add(start, 366) < to ? add(start, 366) : to,
        ),
      );
    const cells = new Map(
      grid.map((g) => [`${g.date}:${g.room_type}`, g.available]),
    );
    const result = [];
    for (let date = from; date < to; date = add(date, 1))
      for (const mapping of rms)
        result.push({
          property_id: c.external_property_id,
          room_type_id: mapping.external_room_type_id,
          date,
          availability: pending
            ? 0
            : (cells.get(`${date}:${mapping.room_type}`) ?? 0),
        });
    return result;
  }
  const plans = (
    await db.query(
      `SELECT p.*,m.external_rate_plan_id FROM rate_plans p JOIN channel_rate_mappings m ON m.rate_plan_id=p.id WHERE m.connection_id=$1`,
      [c.id],
    )
  ).rows;
  const rules = (
    await db.query(
      "SELECT *,stay_date::text FROM selling_rules WHERE property_id=$1 AND stay_date>=$2 AND stay_date<$3",
      [c.property_id, from, to],
    )
  ).rows;
  const overrides = (
    await db.query(
      "SELECT rc.*,stay_date::text FROM rate_calendar rc JOIN rate_plans p ON p.id=rc.rate_plan_id WHERE p.property_id=$1 AND stay_date>=$2 AND stay_date<$3",
      [c.property_id, from, to],
    )
  ).rows;
  const result = [];
  for (let date = from; date < to; date = add(date, 1))
    for (const plan of plans) {
      const rule = rules.find(
        (r) => r.rate_plan_id === plan.id && r.stay_date === date,
      );
      result.push({
        property_id: c.external_property_id,
        rate_plan_id: plan.external_rate_plan_id,
        date,
        rate: String(
          overrides.find(
            (r) => r.rate_plan_id === plan.id && r.stay_date === date,
          )?.nightly_rate_tzs ?? plan.nightly_rate_tzs,
        ),
        stop_sell: pending || !plan.active || !!rule?.stop_sell,
        closed_to_arrival: !!rule?.closed_to_arrival,
        closed_to_departure: !!rule?.closed_to_departure,
        min_stay_arrival: Math.max(plan.min_nights, rule?.min_stay ?? 1),
        min_stay_through: 1,
        max_stay: rule?.max_stay ?? 365,
      });
    }
  return result;
}
async function importFeed(pool, c, provider) {
  // Always drain page one because acknowledgements remove entries from the feed.
  for (let page = 0; page < 20; page++) {
    const revisions = await provider.feed();
    for (const row of revisions) {
      const revision = await transaction(pool, (db) =>
        saveRevision(db, c, row),
      );
      await provider.acknowledge(revision.revision_id);
      await pool.query(
        "UPDATE channel_revisions SET acknowledged_at=now() WHERE connection_id=$1 AND revision_id=$2",
        [c.id, revision.revision_id],
      );
    }
    if (revisions.length < 100) return;
  }
  throw new ChannelProviderError("provider_feed_backlog", true);
}
async function importMessages(pool, c, provider) {
  for (let page = 1; page <= 20; page++) {
    const threads = await provider.threads(page);
    for (const row of threads) {
      const a = row.attributes;
      const t = (
        await pool.query(
          `INSERT INTO channel_threads(connection_id,external_id,booking_id,title,provider,is_closed,last_message_at)
        VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(connection_id,external_id) DO UPDATE SET title=$4,is_closed=$6,last_message_at=$7 RETURNING *`,
          [
            c.id,
            row.id,
            row.relationships?.booking?.data?.id || null,
            String(a.title || "Guest").slice(0, 200),
            String(a.provider || "Channel").slice(0, 80),
            !!a.is_closed,
            a.last_message_received_at || null,
          ],
        )
      ).rows[0];
      for (let mp = 1; mp <= 20; mp++) {
        const messages = await provider.messages(row.id, mp);
        for (const m of messages) {
          const a = m.attributes;
          if (
            m.relationships?.message_thread?.data?.id &&
            m.relationships.message_thread.data.id !== row.id
          )
            throw new ChannelProviderError("provider_property_mismatch");
          await pool.query(
            `INSERT INTO channel_messages(thread_id,external_id,direction,body,status,created_at)
            VALUES($1,$2,$3,$4,'received',$5) ON CONFLICT(thread_id,external_id) DO NOTHING`,
            [
              t.id,
              m.id,
              a.sender === "property" ? "property" : "guest",
              String(a.message || "[Attachment — view in Channex]").slice(
                0,
                10000,
              ),
              a.inserted_at,
            ],
          );
        }
        if (messages.length < 100) break;
      }
    }
    if (threads.length < 100) return;
  }
}
export function createChannelSync({
  pool,
  access,
  send,
  json,
  id,
  assert,
  ApiError,
  providerFactory = createChannex,
}) {
  async function connection(pid, db = pool) {
    return (
      await db.query("SELECT * FROM channel_connections WHERE property_id=$1", [
        pid,
      ])
    ).rows[0];
  }
  async function full(db, c) {
    await db.query(
      `SELECT queue_channel_job($1,'availability',(now() AT TIME ZONE p.time_zone)::date,(now() AT TIME ZONE p.time_zone)::date+500),
      queue_channel_job($1,'restrictions',(now() AT TIME ZONE p.time_zone)::date,(now() AT TIME ZONE p.time_zone)::date+500) FROM properties p WHERE p.id=$2`,
      [c.id, c.property_id],
    );
    await db.query(
      "UPDATE channel_connections SET last_full_sync_at=now() WHERE id=$1",
      [c.id],
    );
  }
  async function webhook(req, res, url) {
    const match = /^\/v1\/webhooks\/channex\/([0-9a-f-]{36})$/.exec(
      url.pathname,
    );
    if (!match) return false;
    if (req.method !== "POST") throw new ApiError(405, "method_not_allowed");
    const c = (
      await pool.query("SELECT * FROM channel_connections WHERE id=$1", [
        id(match[1]),
      ])
    ).rows[0];
    const b = bindingFor(c?.property_id, c);
    if (
      !c ||
      !validWebhookSecret(
        req.headers["x-channex-webhook-secret"],
        b?.webhookSecret,
      )
    )
      throw new ApiError(401, "unauthorized");
    const body = await json(req);
    assert(
      body.property_id === c.external_property_id,
      "provider_property_mismatch",
    );
    assert(
      typeof body.event === "string" &&
        body.event.length <= 80 &&
        typeof body.timestamp === "string" &&
        Number.isFinite(Date.parse(body.timestamp)),
      "invalid_webhook",
    );
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify([
          body.property_id,
          body.event,
          body.timestamp,
          body.payload?.revision_id || body.payload?.message_id || null,
        ]),
      )
      .digest("hex");
    await transaction(pool, async (db) => {
      const inserted = await db.query(
        "INSERT INTO channel_webhook_receipts(connection_id,fingerprint,event) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING fingerprint",
        [c.id, fingerprint, body.event],
      );
      if (!inserted.rowCount) return;
      await db.query(
        "UPDATE channel_connections SET last_webhook_at=now() WHERE id=$1",
        [c.id],
      );
      if (body.event.startsWith("booking"))
        await db.query("SELECT queue_channel_job($1,'feed')", [c.id]);
      if (body.event.startsWith("message") && b.messagesEnabled)
        await db.query("SELECT queue_channel_job($1,'messages')", [c.id]);
      if (body.event === "sync_error")
        await db.query(
          `INSERT INTO channel_events(property_id,kind,outcome,code,created_by) VALUES($1,'delivery','error','provider_channel_sync_error','channex-webhook')`,
          [c.property_id],
        );
    });
    return send(res, 200, { received: true });
  }
  async function handle(req, res, url, parts, pid, subject) {
    if (parts[3] !== "channel-sync") return false;
    const action = parts[4];
    await access(pool, pid, subject, "manage");
    const c = await connection(pid),
      binding = bindingFor(pid, c);
    if (req.method === "GET" && parts.length === 4) {
      const totals = c
        ? (
            await pool.query(
              `SELECT max(completed_at) FILTER (WHERE status='succeeded' AND kind IN ('availability','restrictions')) AS last_ari_at,
         count(*) FILTER (WHERE status IN ('queued','running'))::integer AS waiting_count,
         (SELECT count(*)::integer FROM channel_bookings WHERE connection_id=$1 AND state='needs_attention') AS attention_count
         FROM channel_jobs WHERE connection_id=$1`,
              [c.id],
            )
          ).rows[0]
        : { last_ari_at: null, waiting_count: 0, attention_count: 0 };
      const jobs = c
        ? (
            await pool.query(
              "SELECT id,kind,status,from_date,to_date,attempts,available_at,error_code,task_ids,created_at,completed_at FROM channel_jobs WHERE connection_id=$1 ORDER BY created_at DESC LIMIT 50",
              [c.id],
            )
          ).rows
        : [];
      const bookings = c
        ? (
            await pool.query(
              `SELECT id,reference,channel,state,issue,payload,updated_at FROM channel_bookings WHERE connection_id=$1 ORDER BY (state='needs_attention') DESC,updated_at DESC LIMIT 100`,
              [c.id],
            )
          ).rows
        : [];
      const threads = c
        ? (
            await pool.query(
              "SELECT * FROM channel_threads WHERE connection_id=$1 ORDER BY last_message_at DESC NULLS LAST LIMIT 100",
              [c.id],
            )
          ).rows
        : [];
      return send(res, 200, {
        ...totals,
        enabled: !!c?.sync_enabled,
        environment: c?.environment,
        certified: binding?.certified === true,
        webhook_ready: !!c?.webhook_id,
        last_webhook_at: c?.last_webhook_at,
        last_feed_at: c?.last_feed_at,
        messages_enabled: binding?.messagesEnabled === true,
        payments_enabled: false,
        jobs,
        bookings,
        threads,
      });
    }
    if (!c || !binding) throw new ApiError(409, "provider_not_configured");
    if (req.method === "POST" && action === "enable") {
      const body = await json(req);
      assert(typeof body.enabled === "boolean");
      await transaction(pool, async (db) => {
        const locked = (
          await db.query(
            "SELECT * FROM channel_connections WHERE id=$1 FOR UPDATE",
            [c.id],
          )
        ).rows[0];
        if (body.enabled) {
          if (c.environment === "production" && binding.certified !== true)
            throw new ApiError(409, "provider_certification_required");
          const p = (
            await db.query("SELECT is_reference FROM properties WHERE id=$1", [
              pid,
            ])
          ).rows[0];
          if (c.environment === "staging" && !p.is_reference)
            throw new ApiError(409, "reference_property_required");
          if (locked.status !== "verified")
            throw new ApiError(409, "verify_provider_first");
          const missing = (
            await db.query(
              `SELECT 1 WHERE EXISTS(SELECT 1 FROM rooms r WHERE r.property_id=$1 AND NOT EXISTS(SELECT 1 FROM channel_room_mappings m WHERE m.connection_id=$2 AND m.room_type=r.room_type))
            OR EXISTS(SELECT 1 FROM rate_plans p WHERE p.property_id=$1 AND p.active AND NOT EXISTS(SELECT 1 FROM channel_rate_mappings m WHERE m.connection_id=$2 AND m.rate_plan_id=p.id))
            OR NOT EXISTS(SELECT 1 FROM channel_rate_mappings WHERE connection_id=$2)`,
              [pid, c.id],
            )
          ).rowCount;
          if (missing) throw new ApiError(409, "complete_mapping_first");
        }
        await db.query(
          "UPDATE channel_connections SET sync_enabled=$2 WHERE id=$1",
          [c.id, body.enabled],
        );
        if (body.enabled) {
          await full(db, c);
          await db.query("SELECT queue_channel_job($1,'feed')", [c.id]);
        }
        await db.query(
          `INSERT INTO channel_events(property_id,kind,outcome,code,created_by) VALUES($1,'sync','success',$2,$3)`,
          [pid, body.enabled ? "sync_enabled" : "sync_paused", subject],
        );
      });
      return send(res, 200, { enabled: body.enabled });
    }
    if (req.method === "POST" && action === "webhook") {
      const origin = process.env.CHANNEX_CALLBACK_ORIGIN;
      if (!binding.webhookSecret || !origin?.startsWith("https://"))
        throw new ApiError(409, "webhook_not_configured");
      const webhookId = await providerFactory(binding).registerWebhook(
        `${new URL(origin).origin}/v1/webhooks/channex/${c.id}`,
        binding.webhookSecret,
      );
      await pool.query(
        "UPDATE channel_connections SET webhook_id=$2 WHERE id=$1",
        [c.id, webhookId],
      );
      return send(res, 200, { registered: true });
    }
    if (req.method === "POST" && ["full", "pull", "retry"].includes(action)) {
      if (!c.sync_enabled) throw new ApiError(409, "sync_paused");
      const body = await json(req);
      await transaction(pool, async (db) => {
        if (action === "full") await full(db, c);
        else if (action === "pull") {
          await db.query("SELECT queue_channel_job($1,'feed')", [c.id]);
          if (binding.messagesEnabled)
            await db.query("SELECT queue_channel_job($1,'messages')", [c.id]);
        } else {
          const job = (
            await db.query(
              "SELECT * FROM channel_jobs WHERE id=$1 AND connection_id=$2 AND status='failed' FOR UPDATE",
              [id(body.job_id), c.id],
            )
          ).rows[0];
          if (!job || job.kind === "send_message")
            throw new ApiError(409, "job_not_retryable");
          await db.query("SELECT queue_channel_job($1,$2,$3,$4)", [
            c.id,
            job.kind,
            job.from_date,
            job.to_date,
          ]);
        }
      });
      return send(res, 202, { queued: true });
    }
    if (req.method === "POST" && action === "resolve") {
      const body = await json(req);
      const rev = (
        await pool.query(
          `SELECT r.payload FROM channel_bookings b JOIN channel_revisions r ON r.connection_id=b.connection_id AND r.revision_id=b.revision_id WHERE b.id=$1 AND b.connection_id=$2 AND b.state='needs_attention'`,
          [id(body.booking_id), c.id],
        )
      ).rows[0];
      if (!rev) throw new ApiError(404, "not_found");
      // Replay the already whitelisted revision through the same transactional importer.
      const b = rev.payload;
      const row = {
        id: b.revision_id,
        attributes: {
          ...b,
          property_id: c.external_property_id,
          unique_id: b.reference,
          ota_name: b.channel,
          customer: {
            name: b.customer.name,
            mail: b.customer.email,
            language: b.customer.locale,
          },
          rooms: b.rooms.map((r) => ({
            ...r,
            checkin_date: r.arrival,
            checkout_date: r.departure,
            occupancy: { adults: r.adults },
          })),
        },
      };
      await transaction(pool, (db) => saveRevision(db, c, row));
      return send(res, 200, { processed: true });
    }
    if (action === "messages" && req.method === "GET") {
      const thread = (
        await pool.query(
          "SELECT id FROM channel_threads WHERE id=$1 AND connection_id=$2",
          [id(parts[5]), c.id],
        )
      ).rows[0];
      if (!thread) throw new ApiError(404, "not_found");
      const messages = (
        await pool.query(
          "SELECT id,direction,body,status,created_at FROM channel_messages WHERE thread_id=$1 ORDER BY created_at DESC LIMIT 100",
          [thread.id],
        )
      ).rows.reverse();
      return send(res, 200, { messages });
    }
    if (action === "messages" && req.method === "POST") {
      if (!c.sync_enabled || !binding.messagesEnabled)
        throw new ApiError(409, "messages_not_enabled");
      const body = await json(req),
        key = id(req.headers["idempotency-key"]);
      assert(
        typeof body.message === "string" &&
          body.message.trim().length > 0 &&
          body.message.length <= 5000,
        "invalid_message",
      );
      await transaction(pool, async (db) => {
        const thread = (
          await db.query(
            "SELECT * FROM channel_threads WHERE id=$1 AND connection_id=$2",
            [id(parts[5]), c.id],
          )
        ).rows[0];
        if (!thread || thread.is_closed)
          throw new ApiError(409, "thread_unavailable");
        const m = (
          await db.query(
            `INSERT INTO channel_messages(thread_id,direction,body,status,request_key,created_by) VALUES($1,'property',$2,'queued',$3,$4) ON CONFLICT(thread_id,request_key) DO NOTHING RETURNING id`,
            [thread.id, body.message.trim(), key, subject],
          )
        ).rows[0];
        if (m)
          await db.query(
            "INSERT INTO channel_jobs(connection_id,kind,payload) VALUES($1,'send_message',$2)",
            [c.id, { message_id: m.id, thread_id: thread.id }],
          );
      });
      return send(res, 202, { queued: true });
    }
    throw new ApiError(404, "not_found");
  }
  let stopping = false,
    running = null,
    timer;
  async function tick() {
    if (stopping || running) return;
    running = run();
    try {
      await running;
    } catch {
      console.error("channel_worker_failed");
    } finally {
      running = null;
    }
  }
  async function run() {
    const lock = await pool.connect();
    try {
      if (
        !(
          await lock.query("SELECT pg_try_advisory_lock(814277001) AS acquired")
        ).rows[0].acquired
      )
        return;
      // No two API replicas dispatch concurrently. Recover after an interrupted deployment.
      await transaction(pool, async (db) => {
        const interrupted = (
          await db.query(
            "UPDATE channel_jobs SET status=CASE WHEN kind='send_message' THEN 'uncertain' ELSE 'failed' END,error_code='worker_interrupted',completed_at=now() WHERE status='running' AND started_at<now()-interval '5 minutes' RETURNING *",
          )
        ).rows;
        for (const job of interrupted) {
          if (job.kind === "send_message")
            await db.query(
              "UPDATE channel_messages SET status='uncertain' WHERE id=$1",
              [job.payload.message_id],
            );
          else
            await db.query("SELECT queue_channel_job($1,$2,$3,$4)", [
              job.connection_id,
              job.kind,
              job.from_date,
              job.to_date,
            ]);
        }
      });
      const connections = (
        await pool.query(
          "SELECT * FROM channel_connections WHERE sync_enabled AND status='verified'",
        )
      ).rows;
      for (const c of connections) {
        const binding = bindingFor(c.property_id, c);
        if (
          !binding ||
          (c.environment === "production" && binding.certified !== true)
        )
          continue;
        if (
          !c.last_full_sync_at ||
          Date.now() - Date.parse(c.last_full_sync_at) > 86400000
        )
          await transaction(pool, (db) => full(db, c));
        if (Date.parse(c.next_poll_at) <= Date.now()) {
          await transaction(pool, async (db) => {
            await db.query("SELECT queue_channel_job($1,'feed')", [c.id]);
            if (binding.messagesEnabled)
              await db.query("SELECT queue_channel_job($1,'messages')", [c.id]);
            await db.query(
              "UPDATE channel_connections SET next_poll_at=now()+interval '15 minutes' WHERE id=$1",
              [c.id],
            );
          });
        }
        if (Date.parse(c.next_dispatch_at) > Date.now()) continue;
        const job = await transaction(pool, async (db) => {
          const j = (
            await db.query(
              `SELECT *,from_date::text,to_date::text FROM channel_jobs WHERE connection_id=$1 AND status='queued' AND available_at<=now() ORDER BY CASE WHEN kind='feed' THEN 0 ELSE 1 END,created_at LIMIT 1 FOR UPDATE SKIP LOCKED`,
              [c.id],
            )
          ).rows[0];
          if (!j) return null;
          await db.query(
            "UPDATE channel_jobs SET status='running',attempts=attempts+1,started_at=now() WHERE id=$1",
            [j.id],
          );
          await db.query(
            "UPDATE channel_connections SET next_dispatch_at=now()+interval '4 seconds' WHERE id=$1",
            [c.id],
          );
          return { ...j, attempts: j.attempts + 1 };
        });
        if (!job) continue;
        const provider = providerFactory(binding);
        try {
          let taskIds = [];
          if (["availability", "restrictions"].includes(job.kind)) {
            const values = await ariValues(pool, c, job);
            if (values.length)
              taskIds = await provider.publish(job.kind, values);
          } else if (job.kind === "feed") {
            await importFeed(pool, c, provider);
            await pool.query(
              "UPDATE channel_connections SET last_feed_at=now() WHERE id=$1",
              [c.id],
            );
          } else if (job.kind === "messages") {
            if (!binding.messagesEnabled)
              throw new ChannelProviderError("messages_not_enabled");
            await importMessages(pool, c, provider);
          } else if (job.kind === "send_message") {
            const m = (
              await pool.query(
                `SELECT m.*,t.external_id FROM channel_messages m JOIN channel_threads t ON t.id=m.thread_id WHERE m.id=$1 AND t.connection_id=$2`,
                [job.payload.message_id, c.id],
              )
            ).rows[0];
            if (!m || !binding.messagesEnabled)
              throw new ChannelProviderError("messages_not_enabled");
            const remoteId = await provider.sendMessage(m.external_id, m.body);
            await pool.query(
              "UPDATE channel_messages SET status='sent',external_id=$2 WHERE id=$1",
              [m.id, remoteId],
            );
          }
          await pool.query(
            "UPDATE channel_jobs SET status='succeeded',completed_at=now(),error_code=NULL,task_ids=$2 WHERE id=$1",
            [job.id, taskIds],
          );
        } catch (error) {
          const code =
            error instanceof ChannelProviderError
              ? error.code
              : "sync_processing_failed";
          const uncertain =
            job.kind === "send_message" &&
            ![
              "provider_rate_limited",
              "provider_access_denied",
              "messages_not_enabled",
            ].includes(code);
          const retry = error.retryable && !uncertain && job.attempts < 8;
          await transaction(pool, async (db) => {
            await db.query(
              "UPDATE channel_jobs SET status=$2,error_code=$3,completed_at=now() WHERE id=$1",
              [job.id, uncertain ? "uncertain" : "failed", code],
            );
            if (retry && job.kind !== "send_message") {
              await db.query("SELECT queue_channel_job($1,$2,$3,$4)", [
                c.id,
                job.kind,
                job.from_date,
                job.to_date,
              ]);
              await db.query(
                "UPDATE channel_jobs SET attempts=GREATEST(attempts,$3),available_at=GREATEST(available_at,now()+$4*interval '1 second') WHERE connection_id=$1 AND kind=$2 AND status='queued'",
                [c.id, job.kind, job.attempts, retryDelay(job.attempts)],
              );
            }
            if (job.kind === "send_message") {
              if (retry)
                await db.query(
                  "UPDATE channel_jobs SET status='queued',completed_at=NULL,available_at=now()+$2*interval '1 second' WHERE id=$1",
                  [job.id, retryDelay(job.attempts)],
                );
              await db.query(
                "UPDATE channel_messages SET status=$2 WHERE id=$1",
                [
                  job.payload.message_id,
                  uncertain ? "uncertain" : retry ? "queued" : "failed",
                ],
              );
            }
          });
        }
      }
      await pool.query(
        "DELETE FROM channel_webhook_receipts WHERE received_at<now()-interval '30 days'",
      );
    } finally {
      await lock.query("SELECT pg_advisory_unlock(814277001)");
      lock.release();
    }
  }
  return {
    handle,
    webhook,
    tick,
    start() {
      timer = setInterval(tick, 3000);
      timer.unref();
    },
    async stop() {
      stopping = true;
      clearInterval(timer);
      await running;
    },
  };
}
