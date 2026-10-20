import http from "node:http";
import { Pool } from "pg";
import { verifyToken, createClerkClient } from "@clerk/backend";
import { createHotelOperations } from "./hotel-operations.js";
import { createWorkspace } from "./workspace.js";
import { createStaffAccess } from "./staff-access.js";
import { settlement, originalAmount } from "./money.js";
import { createChannelPayments } from "./channel-payments.js";
import { createChannelSync } from "./channel-sync.js";
import { createChannels } from "./channels.js";
import { createSetupRequests } from "./setup-requests.js";

if (
  !process.env.DATABASE_URL ||
  !process.env.CLERK_JWT_KEY ||
  !process.env.CLERK_ISSUER
) {
  throw new Error("DATABASE_URL, CLERK_JWT_KEY and CLERK_ISSUER are required");
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 5000,
});
const origins = new Set(
  (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);
const permissions = {
  read: [
    "owner",
    "manager",
    "front_desk",
    "housekeeping",
    "finance",
    "maintenance",
  ],
  reservations: ["owner", "manager", "front_desk", "finance"],
  manage: ["owner", "manager"],
  desk: ["owner", "manager", "front_desk"],
  housekeeping: ["owner", "manager", "housekeeping"],
  finance: ["owner", "manager", "finance"],
};
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}
const assert = (ok, code = "invalid_input") => {
  if (!ok) throw new ApiError(400, code);
};
const id = (value) => {
  assert(typeof value === "string" && uuid.test(value), "invalid_id");
  return value;
};
const text = (value, min, max) => {
  assert(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.trim().length <= max,
  );
  return value.trim();
};
const choice = (value, options) => {
  assert(options.includes(value));
  return value;
};
const amount = (value) => {
  assert(
    Number.isSafeInteger(value) && value > 0 && value <= 100000000000,
    "invalid_amount",
  );
  return value;
};
const date = (value) => {
  assert(
    typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
    "invalid_date",
  );
  return value;
};
function send(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(JSON.stringify(body));
}
async function json(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16384) throw new ApiError(413, "body_too_large");
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    assert(body && typeof body === "object" && !Array.isArray(body));
    return body;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "invalid_json");
  }
}
async function actor(req) {
  const match = /^Bearer (\S+)$/i.exec(req.headers.authorization || "");
  if (!match) throw new ApiError(401, "unauthorized");
  try {
    const claims = await verifyToken(match[1], {
      jwtKey: process.env.CLERK_JWT_KEY,
    });
    if (
      claims.iss !== process.env.CLERK_ISSUER ||
      typeof claims.sub !== "string" ||
      !claims.sub
    )
      throw new Error("identity mismatch");
    if (
      process.env.CLERK_AUTHORIZED_PARTIES &&
      claims.azp &&
      !process.env.CLERK_AUTHORIZED_PARTIES.split(",").includes(claims.azp)
    )
      throw new Error("authorized party mismatch");
    return claims.sub;
  } catch {
    throw new ApiError(401, "unauthorized");
  }
}
async function access(db, propertyId, subject, capability) {
  const result = await db.query(
    `SELECT p.id, p.name, p.jurisdiction, p.time_zone, p.is_reference, m.role
    FROM properties p JOIN staff_memberships m ON m.organization_id = p.organization_id
    WHERE p.id = $1 AND m.identity_subject = $2 AND m.revoked_at IS NULL
    AND (m.property_id IS NULL OR m.property_id=p.id)
    ORDER BY (m.role='owner') DESC,(m.role='manager') DESC`,
    [propertyId, subject],
  );
  const property = result.rows[0];
  if (!property) throw new ApiError(404, "property_not_found");
  if (!permissions[capability].includes(property.role))
    throw new ApiError(403, "forbidden");
  return property;
}
async function tx(work) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
async function audit(db, propertyId, subject, action, entityType, entityId) {
  await db.query(
    `INSERT INTO audit_events (property_id, actor_subject, action, entity_type, entity_id)
    VALUES ($1,$2,$3,$4,$5)`,
    [propertyId, subject, action, entityType, entityId],
  );
}
async function lockedReservation(db, propertyId, reservationId) {
  const result = await db.query(
    `SELECT r.*, (SELECT COALESCE(SUM(amount_tzs),0)
    FROM folio_entries WHERE reservation_id = r.id) AS balance_tzs
    FROM reservations r WHERE r.id = $1 AND r.property_id = $2 FOR UPDATE OF r`,
    [reservationId, propertyId],
  );
  if (!result.rowCount) throw new ApiError(404, "reservation_not_found");
  return result.rows[0];
}
const hotel = createHotelOperations({
  pool,
  ApiError,
  assert,
  id,
  text,
  choice,
  amount,
  date,
  send,
  json,
  access,
  tx,
  audit,
  lockedReservation,
});
const workspace = createWorkspace({
  pool,
  tx,
  access,
  send,
  json,
  id,
  text,
  amount,
  assert,
  ApiError,
  audit,
});
const staff = createStaffAccess({
  pool,
  tx,
  access,
  send,
  json,
  id,
  text,
  assert,
  ApiError,
  audit,
  clerk: process.env.CLERK_SECRET_KEY
    ? createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })
    : null,
  loginUrl: process.env.STAFF_WEB_URL?.replace(/\/$/, ""),
});
const channels = createChannels({
  pool,
  tx,
  access,
  send,
  json,
  id,
  assert,
  date,
  audit,
  ApiError,
});
const channelPayments = createChannelPayments({
  pool,
  tx,
  access,
  send,
  json,
  id,
  assert,
  choice,
  amount,
  ApiError,
});
const channelSync = createChannelSync({
  pool,
  access,
  send,
  json,
  id,
  assert,
  ApiError,
});
const setupRequests = createSetupRequests({
  tx,
  send,
  json,
  text,
  id,
  choice,
  assert,
  ApiError,
});
async function handle(req, res) {
  const origin = req.headers.origin;
  if (origin) {
    if (!origins.has(origin)) throw new ApiError(403, "origin_forbidden");
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("vary", "Origin");
    res.setHeader(
      "access-control-allow-headers",
      "Authorization, Content-Type, Idempotency-Key",
    );
    res.setHeader("access-control-allow-methods", "GET, POST, PATCH, OPTIONS");
    if (req.method === "OPTIONS") return send(res, 204, {});
  }
  const url = new URL(req.url, "http://localhost");
  if (req.method === "GET" && url.pathname === "/health")
    return send(res, 200, { status: "ok" });
  if (req.method === "GET" && url.pathname === "/ready") {
    try {
      await pool.query("SELECT 1");
      return send(res, 200, { status: "ready" });
    } catch {
      return send(res, 503, { status: "unavailable" });
    }
  }
  if (!url.pathname.startsWith("/v1/")) throw new ApiError(404, "not_found");
  if (url.pathname.startsWith("/v1/public/")) {
    if ((await setupRequests(req, res, url)) !== false) return;
    const handled = await hotel.handlePublic(req, res, url);
    if (handled !== false) return;
    throw new ApiError(404, "not_found");
  }
  if ((await channelSync.webhook(req, res, url)) !== false) return;
  const subject = await actor(req);
  if (req.method === "GET" && url.pathname === "/v1/me") {
    await staff.claim(subject);
    const result = await pool.query(
      `SELECT DISTINCT ON(p.id) p.id, p.name, p.jurisdiction, p.default_locale, p.is_reference, p.reference_seeded_at, m.role
      FROM staff_memberships m JOIN properties p ON p.organization_id = m.organization_id
      WHERE m.identity_subject = $1 AND m.revoked_at IS NULL AND (m.property_id IS NULL OR m.property_id=p.id)
      ORDER BY p.id,(m.role='owner') DESC,(m.role='manager') DESC`,
      [subject],
    );
    return send(res, 200, {
      features: { multi_currency: true },
      properties: result.rows.map((property) => ({
        ...property,
        reference_setup_allowed:
          property.id === process.env.REFERENCE_PROPERTY_ID &&
          property.role === "owner" &&
          !property.reference_seeded_at,
      })),
    });
  }
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] !== "v1" || parts[1] !== "properties" || parts.length < 4)
    throw new ApiError(404, "not_found");
  const propertyId = id(parts[2]),
    resource = parts[3];
  if ((await staff.handle(req, res, parts, propertyId, subject)) !== false)
    return;
  const scope = await access(pool, propertyId, subject, "read");
  if (scope.role === "maintenance" && resource !== "work-orders")
    throw new ApiError(403, "forbidden");
  if ((await channelPayments(req, res, parts, propertyId, subject)) !== false)
    return;
  if (
    (await channelSync.handle(req, res, url, parts, propertyId, subject)) !==
    false
  )
    return;
  if ((await channels(req, res, url, parts, propertyId, subject)) !== false)
    return;
  if ((await workspace(req, res, url, parts, propertyId, subject)) !== false)
    return;
  const operation = await hotel.handleStaff(
    req,
    res,
    url,
    parts,
    propertyId,
    subject,
  );
  if (operation !== false) return;
  if (resource === "rooms" && req.method === "GET" && parts.length === 4) {
    await access(pool, propertyId, subject, "read");
    const result = await pool.query(
      `SELECT id, number, room_type, nightly_rate_tzs, housekeeping_status, blocked_reason,
      EXISTS(SELECT 1 FROM maintenance_tickets m WHERE m.room_id=rooms.id AND m.status<>'resolved') AS maintenance_open
      FROM rooms WHERE property_id = $1 ORDER BY number`,
      [propertyId],
    );
    return send(res, 200, { rooms: result.rows });
  }
  if (resource === "rooms" && req.method === "POST" && parts.length === 4) {
    const body = await json(req);
    const number = text(body.number, 1, 32),
      roomType = text(body.room_type, 1, 100);
    const rate = amount(body.nightly_rate_tzs);
    const blockedReason =
      body.blocked_reason == null ? null : text(body.blocked_reason, 1, 300);
    const room = await tx(async (db) => {
      await access(db, propertyId, subject, "manage");
      const next = (
        await db.query(
          `INSERT INTO rooms (property_id, number, room_type, nightly_rate_tzs, blocked_reason)
        VALUES ($1,$2,$3,$4,$5) RETURNING *`,
          [propertyId, number, roomType, rate, blockedReason],
        )
      ).rows[0];
      await audit(db, propertyId, subject, "room.created", "room", next.id);
      return next;
    });
    return send(res, 201, { room });
  }
  if (resource === "rooms" && req.method === "PATCH" && parts.length === 5) {
    const roomId = id(parts[4]),
      body = await json(req);
    assert(
      Object.keys(body).length > 0 &&
        Object.keys(body).every((key) =>
          [
            "housekeeping_status",
            "blocked_reason",
            "number",
            "room_type",
            "nightly_rate_tzs",
          ].includes(key),
        ),
    );
    if (body.housekeeping_status !== undefined)
      choice(body.housekeeping_status, ["ready", "dirty", "inspect"]);
    if (body.blocked_reason != null) text(body.blocked_reason, 1, 300);
    if (body.number !== undefined) text(body.number, 1, 32);
    if (body.room_type !== undefined) text(body.room_type, 1, 100);
    if (body.nightly_rate_tzs !== undefined) amount(body.nightly_rate_tzs);
    const changesDetails = ["number", "room_type", "nightly_rate_tzs"].some(
      (key) => body[key] !== undefined,
    );
    const room = await tx(async (db) => {
      await access(
        db,
        propertyId,
        subject,
        body.blocked_reason !== undefined || changesDetails
          ? "manage"
          : "housekeeping",
      );
      const prior = (
        await db.query(
          "SELECT * FROM rooms WHERE id = $1 AND property_id = $2 FOR UPDATE",
          [roomId, propertyId],
        )
      ).rows[0];
      if (!prior) throw new ApiError(404, "room_not_found");
      if (
        (body.number !== undefined && body.number !== prior.number) ||
        (body.room_type !== undefined && body.room_type !== prior.room_type)
      ) {
        const booked = await db.query(
          "SELECT 1 FROM reservations WHERE room_id = $1 LIMIT 1",
          [roomId],
        );
        if (booked.rowCount) throw new ApiError(409, "room_has_reservations");
      }
      const next = (
        await db.query(
          `UPDATE rooms SET housekeeping_status = $3, blocked_reason = $4,
          number = $5, room_type = $6, nightly_rate_tzs = $7
        WHERE id = $1 AND property_id = $2 RETURNING *`,
          [
            roomId,
            propertyId,
            body.housekeeping_status ?? prior.housekeeping_status,
            body.blocked_reason === undefined
              ? prior.blocked_reason
              : body.blocked_reason,
            body.number ?? prior.number,
            body.room_type ?? prior.room_type,
            body.nightly_rate_tzs ?? prior.nightly_rate_tzs,
          ],
        )
      ).rows[0];
      await audit(db, propertyId, subject, "room.updated", "room", roomId);
      return next;
    });
    return send(res, 200, { room });
  }
  if (
    resource === "reservations" &&
    req.method === "GET" &&
    parts.length === 4
  ) {
    await access(pool, propertyId, subject, "reservations");
    const from = date(url.searchParams.get("from")),
      to = date(url.searchParams.get("to"));
    assert(
      from < to && (Date.parse(to) - Date.parse(from)) / 86400000 <= 366,
      "invalid_range",
    );
    const result = await pool.query(
      `SELECT r.*, rm.number AS room_number,
      (SELECT COALESCE(SUM(amount_tzs),0) FROM folio_entries f WHERE f.reservation_id = r.id) AS balance_tzs
      FROM reservations r JOIN rooms rm ON rm.id = r.room_id
      WHERE r.property_id = $1 AND r.arrival < $3 AND r.departure > $2
      ORDER BY r.arrival, rm.number LIMIT 1000`,
      [propertyId, from, to],
    );
    return send(res, 200, { reservations: result.rows });
  }
  if (
    resource === "reservations" &&
    req.method === "POST" &&
    parts.length === 4
  ) {
    const body = await json(req);
    const requestKey = id(req.headers["idempotency-key"]);
    const roomId = id(body.room_id),
      arrival = date(body.arrival),
      departure = date(body.departure);
    const nights = (Date.parse(departure) - Date.parse(arrival)) / 86400000;
    assert(nights >= 1 && nights <= 365, "invalid_dates");
    const name = text(body.guest_name, 2, 200);
    const email = body.guest_email
      ? text(body.guest_email, 3, 254).toLowerCase()
      : null;
    if (email)
      assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "invalid_email");
    assert(
      Number.isInteger(body.adults) && body.adults >= 1 && body.adults <= 20,
    );
    const source = choice(body.source, [
      "direct",
      "walk_in",
      "booking_com",
      "other",
    ]);
    const locale = choice(body.guest_locale ?? "en", ["en", "sw"]);
    const reservation = await tx(async (db) => {
      await access(db, propertyId, subject, "desk");
      const room = (
        await db.query(
          "SELECT * FROM rooms WHERE id = $1 AND property_id = $2 FOR UPDATE",
          [roomId, propertyId],
        )
      ).rows[0];
      if (!room) throw new ApiError(404, "room_not_found");
      if (room.blocked_reason) throw new ApiError(409, "room_blocked");
      const quote = await hotel.quoteRoom(
        db,
        propertyId,
        roomId,
        arrival,
        departure,
        false,
        body.rate_plan_id === undefined ? null : id(body.rate_plan_id),
      );
      const override =
        body.nightly_rate_tzs === undefined
          ? null
          : amount(body.nightly_rate_tzs);
      if (override !== null) await access(db, propertyId, subject, "manage");
      return hotel.createReservation(db, {
        propertyId,
        roomId,
        guestName: name,
        guestEmail: email,
        arrival,
        departure,
        adults: body.adults,
        source,
        locale,
        requestKey,
        subject,
        quote,
        nightlyOverride: override,
      });
    });
    return send(res, 201, { reservation });
  }
  if (
    resource === "reservations" &&
    req.method === "POST" &&
    parts.length === 6 &&
    ["check-in", "check-out", "cancel"].includes(parts[5])
  ) {
    const reservationId = id(parts[4]),
      action = parts[5];
    const reservation = await tx(async (db) => {
      const property = await access(db, propertyId, subject, "desk");
      const current = await lockedReservation(db, propertyId, reservationId);
      if (action === "check-in") {
        if (current.status !== "reserved")
          throw new ApiError(409, "invalid_status");
        const room = (
          await db.query("SELECT * FROM rooms WHERE id = $1 FOR UPDATE", [
            current.room_id,
          ])
        ).rows[0];
        if (
          room.housekeeping_status !== "ready" ||
          room.blocked_reason ||
          (await hotel.activeMaintenance(db, propertyId, current.room_id))
        )
          throw new ApiError(409, "room_not_ready");
        const today = (
          await db.query("SELECT (now() AT TIME ZONE $1)::date AS today", [
            property.time_zone,
          ])
        ).rows[0].today
          .toISOString()
          .slice(0, 10);
        if (
          today < current.arrival.toISOString().slice(0, 10) ||
          today >= current.departure.toISOString().slice(0, 10)
        ) {
          throw new ApiError(409, "outside_stay_dates");
        }
        const occupied = await db.query(
          "SELECT 1 FROM reservations WHERE room_id = $1 AND status = 'inhouse' AND id <> $2",
          [current.room_id, reservationId],
        );
        if (occupied.rowCount) throw new ApiError(409, "room_occupied");
      } else if (action === "check-out") {
        if (current.status !== "inhouse")
          throw new ApiError(409, "invalid_status");
        if (Number(current.balance_tzs) !== 0)
          throw new ApiError(409, "balance_due");
        await db.query(
          "UPDATE rooms SET housekeeping_status = 'dirty' WHERE id = $1",
          [current.room_id],
        );
      } else {
        if (current.status !== "reserved")
          throw new ApiError(409, "invalid_status");
        const charge = await db.query(
          `SELECT COALESCE(SUM(amount_tzs),0) AS total
          FROM folio_entries WHERE reservation_id=$1 AND kind NOT IN ('payment','refund')`,
          [reservationId],
        );
        if (Number(charge.rows[0].total) !== 0) {
          await db.query(
            `INSERT INTO folio_entries (property_id, reservation_id, kind, amount_tzs, description, created_by_subject)
            VALUES ($1,$2,'adjustment',$3,'Reservation cancelled',$4)`,
            [propertyId, reservationId, -Number(charge.rows[0].total), subject],
          );
        }
      }
      const status = {
        "check-in": "inhouse",
        "check-out": "departed",
        cancel: "cancelled",
      }[action];
      const next = (
        await db.query(
          "UPDATE reservations SET status = $3, updated_at = now() WHERE id = $1 AND property_id = $2 RETURNING *",
          [reservationId, propertyId, status],
        )
      ).rows[0];
      await audit(
        db,
        propertyId,
        subject,
        `reservation.${action}`,
        "reservation",
        reservationId,
      );
      return next;
    });
    return send(res, 200, { reservation });
  }
  if (
    resource === "reservations" &&
    req.method === "GET" &&
    parts.length === 6 &&
    parts[5] === "folio"
  ) {
    const reservationId = id(parts[4]);
    await access(pool, propertyId, subject, "reservations");
    const found = await pool.query(
      "SELECT 1 FROM reservations WHERE id = $1 AND property_id = $2",
      [reservationId, propertyId],
    );
    if (!found.rowCount) throw new ApiError(404, "reservation_not_found");
    const result = await pool.query(
      `SELECT f.id,f.kind,f.amount_tzs,f.description,f.payment_method,f.external_reference,f.created_at,
      f.settlement_currency,COALESCE(f.original_amount,f.amount_tzs::numeric) AS original_amount,f.tzs_per_unit,
      CASE WHEN f.kind='payment' THEN -COALESCE(f.original_amount,f.amount_tzs::numeric) -
        COALESCE((SELECT SUM(COALESCE(refund.original_amount,refund.amount_tzs::numeric))
        FROM refund_records rr JOIN folio_entries refund ON refund.id=rr.refund_entry_id
        WHERE rr.payment_entry_id=f.id),0) ELSE NULL END AS remaining_refundable_amount
      FROM folio_entries f WHERE f.reservation_id=$1 ORDER BY f.created_at,f.id`,
      [reservationId],
    );
    return send(res, 200, { entries: result.rows });
  }
  if (
    resource === "reservations" &&
    req.method === "POST" &&
    parts.length === 6 &&
    parts[5] === "payments"
  ) {
    const reservationId = id(parts[4]),
      body = await json(req);
    const requestKey = id(req.headers["idempotency-key"]);
    const payment = settlement(body, { assert, choice, amount });
    const value = payment.amountTzs;
    const method = choice(body.method, [
      "cash",
      "bank_transfer",
      "mobile_money",
      "card_external",
    ]);
    const reference =
      body.reference == null ? null : text(body.reference, 1, 100);
    if (method !== "cash") assert(reference, "reference_required");
    const result = await tx(async (db) => {
      await access(db, propertyId, subject, "finance");
      const current = await lockedReservation(db, propertyId, reservationId);
      const previous = (
        await db.query(
          `SELECT * FROM folio_entries WHERE property_id=$1 AND request_key=$2`,
          [propertyId, requestKey],
        )
      ).rows[0];
      if (previous) {
        if (
          previous.reservation_id !== reservationId ||
          previous.kind !== "payment" ||
          Number(previous.amount_tzs) !== -value ||
          previous.settlement_currency !== payment.currency ||
          originalAmount(previous) !== `-${payment.originalAmount}` ||
          previous.tzs_per_unit !== payment.rate ||
          previous.payment_method !== method ||
          previous.external_reference !== reference
        )
          throw new ApiError(409, "request_key_reused");
        return { entry: previous, replayed: true };
      }
      if (
        !["reserved", "inhouse"].includes(current.status) ||
        value > Number(current.balance_tzs)
      )
        throw new ApiError(409, "invalid_payment");
      const next = (
        await db.query(
          `INSERT INTO folio_entries
        (property_id, reservation_id, kind, amount_tzs, description, payment_method, external_reference, created_by_subject, request_key,
        settlement_currency, original_amount, tzs_per_unit)
        VALUES ($1,$2,'payment',$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
          [
            propertyId,
            reservationId,
            -value,
            "External payment recorded",
            method,
            reference,
            subject,
            requestKey,
            payment.currency,
            `-${payment.originalAmount}`,
            payment.rate,
          ],
        )
      ).rows[0];
      await audit(
        db,
        propertyId,
        subject,
        "payment.recorded",
        "reservation",
        reservationId,
      );
      return { entry: next, replayed: false };
    });
    return send(res, result.replayed ? 200 : 201, result);
  }
  throw new ApiError(404, "not_found");
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    if (res.headersSent) return res.end();
    if (error.code === "23P01")
      return send(res, 409, { error: "room_unavailable" });
    if (error.code === "23505")
      return send(res, 409, { error: "already_exists" });
    if (error instanceof ApiError)
      return send(res, error.status, { error: error.code });
    console.error("request_failed", {
      code: error.code || "internal",
      path: req.url?.split("?")[0],
    });
    return send(res, 500, { error: "internal_error" });
  });
});
server.listen(Number(process.env.PORT || 3000), "0.0.0.0");
const expireSetupRequests = () =>
  pool
    .query("DELETE FROM setup_requests WHERE expires_at < now()")
    .catch(() => console.error("setup_request_retention_failed"));
void expireSetupRequests();
const setupRetention = setInterval(expireSetupRequests, 60 * 60 * 1000);
setupRetention.unref();
if (process.env.CHANNEL_WORKER_ENABLED === "true") channelSync.start();
const shutdown = async () => {
  clearInterval(setupRetention);
  server.close();
  await channelSync.stop();
  await pool.end();
};
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
