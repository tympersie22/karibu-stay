import { createHash, timingSafeEqual } from "node:crypto";

export function createSetupRequests({
  tx,
  send,
  json,
  text,
  id,
  choice,
  assert,
  ApiError,
}) {
  return async (req, res, url) => {
    if (url.pathname !== "/v1/public/setup-requests" || req.method !== "POST")
      return false;
    const expected = process.env.PUBLIC_BOOKING_PROXY_TOKEN;
    const supplied = req.headers["x-public-booking-token"];
    if (
      !expected ||
      typeof supplied !== "string" ||
      Buffer.byteLength(expected) !== Buffer.byteLength(supplied) ||
      !timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))
    )
      throw new ApiError(403, "setup_proxy_required");
    const body = await json(req);
    assert(!body.website && body.contact_consent === true);
    const key = id(req.headers["idempotency-key"]);
    const data = {
      contact_name: text(body.contact_name, 2, 100),
      email: text(body.email, 3, 254).toLowerCase(),
      hotel_name: text(body.hotel_name, 2, 160),
      location: text(body.location, 2, 160),
      room_count: body.room_count,
      property_count: body.property_count,
      plan: choice(body.plan, ["essential", "growth", "collection"]),
      locale: choice(body.locale, ["en", "sw"]),
    };
    assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email), "invalid_email");
    assert(
      Number.isInteger(data.room_count) &&
        data.room_count >= 1 &&
        data.room_count <= 10000,
    );
    assert(
      Number.isInteger(data.property_count) &&
        data.property_count >= 1 &&
        data.property_count <= data.room_count &&
        data.property_count <= 1000,
    );
    assert(
      data.plan === "collection" ||
        (data.property_count === 1 &&
          data.room_count <= (data.plan === "essential" ? 15 : 50)),
      "plan_capacity",
    );
    const fingerprint = createHash("sha256")
      .update(JSON.stringify(data))
      .digest("hex");
    const result = await tx(async (db) => {
      // Serialize the small intake queue, including idempotency and rate limits.
      await db.query("SELECT pg_advisory_xact_lock(70952027)");
      await db.query("DELETE FROM setup_requests WHERE expires_at < now()");
      const existing = (
        await db.query(
          "SELECT id,fingerprint FROM setup_requests WHERE request_key=$1",
          [key],
        )
      ).rows[0];
      if (existing) {
        if (existing.fingerprint !== fingerprint)
          throw new ApiError(409, "idempotency_conflict");
        return { id: existing.id, repeated: true };
      }
      const limits = (
        await db.query(
          `SELECT count(*) FILTER(WHERE email=$1)::int AS email_count, count(*)::int AS total
        FROM setup_requests WHERE created_at>now()-interval '1 hour'`,
          [data.email],
        )
      ).rows[0];
      if (limits.email_count >= 3 || limits.total >= 100)
        throw new ApiError(429, "too_many_requests");
      const row = (
        await db.query(
          `INSERT INTO setup_requests(request_key,fingerprint,contact_name,email,hotel_name,location,room_count,property_count,plan,locale)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
          [key, fingerprint, ...Object.values(data)],
        )
      ).rows[0];
      return { ...row, repeated: false };
    });
    send(res, result.repeated ? 200 : 201, {
      request: { id: result.id, status: "received" },
    });
  };
}
