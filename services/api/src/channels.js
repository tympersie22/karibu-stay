import {
  channelNames,
  calendarDays,
  inventoryGrid,
  readiness,
} from "./channel-domain.js";
import { bindingFor, createChannex, ChannelProviderError } from "./channex.js";

export function createChannels({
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
}) {
  const event = (db, propertyId, subject, kind, outcome, code) =>
    db.query(
      `INSERT INTO channel_events(property_id,created_by,kind,outcome,code) VALUES($1,$2,$3,$4,$5)`,
      [propertyId, subject, kind, outcome, code],
    );
  async function data(db, propertyId) {
    const connection =
      (
        await db.query(
          "SELECT * FROM channel_connections WHERE property_id=$1",
          [propertyId],
        )
      ).rows[0] || null;
    const rooms = (
      await db.query(
        `SELECT r.id,r.number,r.room_type,r.blocked_reason,
      EXISTS(SELECT 1 FROM maintenance_tickets m WHERE m.room_id=r.id AND m.status<>'resolved') AS maintenance_open
      FROM rooms r WHERE r.property_id=$1 ORDER BY r.number`,
        [propertyId],
      )
    ).rows;
    const plans = (
      await db.query(
        "SELECT * FROM rate_plans WHERE property_id=$1 ORDER BY room_type,name",
        [propertyId],
      )
    ).rows;
    const roomMappings = connection
      ? (
          await db.query(
            "SELECT * FROM channel_room_mappings WHERE connection_id=$1",
            [connection.id],
          )
        ).rows
      : [];
    const rateMappings = connection
      ? (
          await db.query(
            "SELECT * FROM channel_rate_mappings WHERE connection_id=$1",
            [connection.id],
          )
        ).rows
      : [];
    return {
      connection,
      rooms,
      plans,
      roomMappings,
      rateMappings,
      credentialReady: !!bindingFor(propertyId, connection),
    };
  }
  const range = (url) => {
    const from = date(url.searchParams.get("from")),
      to = date(url.searchParams.get("to"));
    let days;
    try {
      days = calendarDays(from, to);
    } catch {
      throw new ApiError(400, "invalid_range");
    }
    assert(days.length <= 90, "range_max_90_days");
    return { from, to, days };
  };
  return async function handle(req, res, url, parts, propertyId, subject) {
    if (parts[3] !== "channels") return false;
    await access(pool, propertyId, subject, "manage");
    const action = parts[4];
    if (
      req.method === "POST" &&
      (parts.length === 4 || action === "mappings")
    ) {
      const busy = (
        await pool.query(
          `SELECT 1 FROM channel_connections c WHERE c.property_id=$1 AND
        (c.sync_enabled OR EXISTS(SELECT 1 FROM channel_jobs j WHERE j.connection_id=c.id AND j.status='running'))`,
          [propertyId],
        )
      ).rowCount;
      if (busy) throw new ApiError(409, "pause_sync_before_mapping");
    }
    if (req.method === "GET" && parts.length === 4) {
      const state = await data(pool, propertyId);
      const binding = bindingFor(propertyId, state.connection);
      const active =
        !!state.connection?.sync_enabled &&
        !!binding &&
        (state.connection.environment === "staging" ||
          binding.certified === true);
      const events = (
        await pool.query(
          "SELECT id,kind,outcome,code,created_at FROM channel_events WHERE property_id=$1 ORDER BY created_at DESC,id LIMIT 50",
          [propertyId],
        )
      ).rows;
      return send(res, 200, {
        ...state,
        checks: readiness(state),
        events,
        live_sync_enabled:
          !!state.connection?.sync_enabled &&
          state.connection.environment === "production" &&
          binding?.certified === true,
        synchronization_enabled: !!state.connection?.sync_enabled,
        capabilities: {
          inventory: true,
          selling_rules: true,
          provider_catalog: true,
          ota_reservations: true,
          rate_publishing: true,
          messaging:
            bindingFor(propertyId, state.connection)?.messagesEnabled === true,
          payment_processing:
            bindingFor(propertyId, state.connection)?.paymentsEnabled ===
              true &&
            !!bindingFor(propertyId, state.connection)?.paymentProviderId,
        },
      });
    }
    if (req.method === "POST" && parts.length === 4) {
      const body = await json(req);
      assert(["staging", "production"].includes(body.environment));
      const external = body.external_property_id
        ? id(body.external_property_id)
        : null;
      assert(
        Array.isArray(body.channels) &&
          body.channels.length > 0 &&
          body.channels.length <= 5 &&
          body.channels.every((c) => Object.hasOwn(channelNames, c)),
        "invalid_channels",
      );
      const channels = [...new Set(body.channels)];
      const connection = await tx(async (db) => {
        await access(db, propertyId, subject, "manage");
        await db.query("SELECT id FROM properties WHERE id=$1 FOR UPDATE", [
          propertyId,
        ]);
        const prior = (
          await db.query(
            "SELECT * FROM channel_connections WHERE property_id=$1 FOR UPDATE",
            [propertyId],
          )
        ).rows[0];
        const changed =
          prior &&
          (prior.external_property_id !== external ||
            prior.environment !== body.environment);
        if (changed) {
          const history = (
            await db.query(
              "SELECT 1 FROM channel_revisions WHERE connection_id=$1 LIMIT 1",
              [prior.id],
            )
          ).rowCount;
          if (history)
            throw new ApiError(409, "connection_has_booking_history");
          await db.query(
            "UPDATE channel_jobs SET status='failed',error_code='connection_changed' WHERE connection_id=$1 AND status='queued'",
            [prior.id],
          );
          await db.query(
            "DELETE FROM channel_rate_mappings WHERE connection_id=$1",
            [prior.id],
          );
          await db.query(
            "DELETE FROM channel_room_mappings WHERE connection_id=$1",
            [prior.id],
          );
        }
        const next = (
          await db.query(
            `INSERT INTO channel_connections(property_id,environment,external_property_id,channels)
          VALUES($1,$2,$3,$4) ON CONFLICT(property_id) DO UPDATE SET environment=$2,external_property_id=$3,channels=$4,
          status=CASE WHEN $5 THEN 'draft' ELSE channel_connections.status END,
          verified_at=CASE WHEN $5 THEN NULL ELSE channel_connections.verified_at END,
          catalog=CASE WHEN $5 THEN '{"room_types":[],"rate_plans":[]}'::jsonb ELSE channel_connections.catalog END,
          last_error=NULL,updated_at=now() RETURNING *`,
            [propertyId, body.environment, external, channels, !!changed],
          )
        ).rows[0];
        await event(db, propertyId, subject, "setup", "success", "setup_saved");
        await audit(
          db,
          propertyId,
          subject,
          "channels.configured",
          "channel_connection",
          next.id,
        );
        return next;
      });
      return send(res, 200, { connection });
    }
    if (req.method === "POST" && action === "verify" && parts.length === 5) {
      // Lease avoids repeated clicks, parallel credential checks and provider rate-limit storms.
      const current = (
        await pool.query(
          `UPDATE channel_connections SET last_attempt_at=now() WHERE property_id=$1
        AND (last_attempt_at IS NULL OR last_attempt_at<now()-interval '30 seconds') RETURNING *`,
          [propertyId],
        )
      ).rows[0];
      if (!current) throw new ApiError(409, "save_setup_or_wait_30_seconds");
      const binding = bindingFor(propertyId, current);
      if (!binding) throw new ApiError(409, "provider_not_configured");
      try {
        const catalog = await createChannex(binding).catalog();
        await tx(async (db) => {
          await access(db, propertyId, subject, "manage");
          const found = (
            await db.query(
              "SELECT * FROM channel_connections WHERE id=$1 FOR UPDATE",
              [current.id],
            )
          ).rows[0];
          if (found.updated_at.getTime() !== current.updated_at.getTime())
            throw new ApiError(409, "connection_changed");
          await db.query(
            `UPDATE channel_connections SET catalog=$2,verified_at=now(),status='verified',last_error=NULL,updated_at=now() WHERE id=$1`,
            [current.id, JSON.stringify(catalog)],
          );
          // Mapping references removed by the provider must be mapped again.
          await db.query(
            "DELETE FROM channel_rate_mappings WHERE connection_id=$1 AND NOT(external_rate_plan_id=ANY($2::uuid[]))",
            [current.id, catalog.rate_plans.map((p) => p.id)],
          );
          await db.query(
            "DELETE FROM channel_room_mappings WHERE connection_id=$1 AND NOT(external_room_type_id=ANY($2::uuid[]))",
            [current.id, catalog.room_types.map((r) => r.id)],
          );
          await event(
            db,
            propertyId,
            subject,
            "verification",
            "success",
            "catalog_verified",
          );
        });
        return send(res, 200, { verified: true });
      } catch (error) {
        if (!(error instanceof ChannelProviderError)) throw error;
        await pool.query(
          `UPDATE channel_connections SET status='draft',verified_at=NULL,last_error=$2 WHERE id=$1 AND updated_at=$3`,
          [current.id, error.code, current.updated_at],
        );
        await event(
          pool,
          propertyId,
          subject,
          "verification",
          "error",
          error.code,
        );
        throw new ApiError(502, error.code);
      }
    }
    if (req.method === "POST" && action === "mappings" && parts.length === 5) {
      const body = await json(req);
      assert(
        Array.isArray(body.rooms) &&
          Array.isArray(body.rates) &&
          body.rooms.length <= 100 &&
          body.rates.length <= 200 &&
          [...body.rooms, ...body.rates].every(
            (m) => m && typeof m === "object" && !Array.isArray(m),
          ),
        "invalid_mappings",
      );
      await tx(async (db) => {
        await access(db, propertyId, subject, "manage");
        await db.query(
          "SELECT id FROM channel_connections WHERE property_id=$1 FOR UPDATE",
          [propertyId],
        );
        const s = await data(db, propertyId);
        assert(s.connection?.status === "verified", "verify_provider_first");
        const seenRooms = new Set(),
          seenExternal = new Set(),
          seenPlans = new Set(),
          seenRateIds = new Set();
        for (const m of body.rooms) {
          id(m.external_room_type_id);
          assert(
            s.rooms.some((r) => r.room_type === m.room_type) &&
              s.connection.catalog.room_types.some(
                (r) => r.id === m.external_room_type_id,
              ),
            "unknown_room_mapping",
          );
          assert(
            !seenRooms.has(m.room_type) &&
              !seenExternal.has(m.external_room_type_id),
            "duplicate_room_mapping",
          );
          seenRooms.add(m.room_type);
          seenExternal.add(m.external_room_type_id);
        }
        for (const m of body.rates) {
          id(m.rate_plan_id);
          id(m.external_rate_plan_id);
          const plan = s.plans.find((p) => p.id === m.rate_plan_id && p.active);
          const remote = s.connection.catalog.rate_plans.find(
            (p) => p.id === m.external_rate_plan_id,
          );
          const room = body.rooms.find((r) => r.room_type === plan?.room_type);
          assert(
            plan &&
              remote &&
              room &&
              remote.room_type_id === room.external_room_type_id,
            "rate_room_mapping_mismatch",
          );
          assert(remote.currency === "TZS", "provider_rate_currency_mismatch");
          assert(
            !seenPlans.has(m.rate_plan_id) &&
              !seenRateIds.has(m.external_rate_plan_id),
            "duplicate_rate_mapping",
          );
          seenPlans.add(m.rate_plan_id);
          seenRateIds.add(m.external_rate_plan_id);
        }
        await db.query(
          "DELETE FROM channel_rate_mappings WHERE connection_id=$1",
          [s.connection.id],
        );
        await db.query(
          "DELETE FROM channel_room_mappings WHERE connection_id=$1",
          [s.connection.id],
        );
        for (const m of body.rooms)
          await db.query(
            "INSERT INTO channel_room_mappings(connection_id,room_type,external_room_type_id) VALUES($1,$2,$3)",
            [s.connection.id, m.room_type, m.external_room_type_id],
          );
        for (const m of body.rates)
          await db.query(
            "INSERT INTO channel_rate_mappings(connection_id,property_id,rate_plan_id,external_rate_plan_id) VALUES($1,$2,$3,$4)",
            [
              s.connection.id,
              propertyId,
              m.rate_plan_id,
              m.external_rate_plan_id,
            ],
          );
        await event(
          db,
          propertyId,
          subject,
          "mapping",
          "success",
          "mappings_saved",
        );
        await audit(
          db,
          propertyId,
          subject,
          "channels.mapped",
          "channel_connection",
          s.connection.id,
        );
      });
      return send(res, 200, { saved: true });
    }
    if (req.method === "GET" && action === "inventory" && parts.length === 5) {
      const { from, to } = range(url);
      const s = await data(pool, propertyId);
      const stays = (
        await pool.query(
          `SELECT id,room_id,arrival::text,departure::text,status,source,nightly_rate_tzs FROM reservations
        WHERE property_id=$1 AND arrival<$3 AND departure>$2`,
          [propertyId, from, to],
        )
      ).rows;
      const rules = (
        await pool.query(
          `SELECT rate_plan_id,stay_date::text,stop_sell,closed_to_arrival,closed_to_departure,min_stay,max_stay
        FROM selling_rules WHERE property_id=$1 AND stay_date>=$2 AND stay_date<$3 ORDER BY stay_date`,
          [propertyId, from, to],
        )
      ).rows;
      const rates = (
        await pool.query(
          `SELECT c.rate_plan_id,c.stay_date::text,c.nightly_rate_tzs FROM rate_calendar c JOIN rate_plans p ON p.id=c.rate_plan_id
        WHERE p.property_id=$1 AND c.stay_date>=$2 AND c.stay_date<$3`,
          [propertyId, from, to],
        )
      ).rows;
      return send(res, 200, {
        from,
        to,
        inventory: inventoryGrid(s.rooms, stays, from, to),
        rules,
        rates,
      });
    }
    if (req.method === "POST" && action === "rules" && parts.length === 5) {
      const body = await json(req),
        planId = id(body.rate_plan_id),
        from = date(body.from),
        to = date(body.to);
      let dates;
      try {
        dates = calendarDays(from, to);
      } catch {
        throw new ApiError(400, "invalid_range");
      }
      assert(dates.length <= 90, "range_max_90_days");
      for (const key of [
        "stop_sell",
        "closed_to_arrival",
        "closed_to_departure",
      ])
        assert(typeof body[key] === "boolean", "invalid_rule");
      assert(
        Number.isInteger(body.min_stay) &&
          body.min_stay >= 1 &&
          Number.isInteger(body.max_stay) &&
          body.max_stay >= body.min_stay &&
          body.max_stay <= 365,
        "invalid_stay_limits",
      );
      await tx(async (db) => {
        await access(db, propertyId, subject, "manage");
        const plan = await db.query(
          "SELECT id,min_nights FROM rate_plans WHERE id=$1 AND property_id=$2 AND active FOR UPDATE",
          [planId, propertyId],
        );
        if (!plan.rowCount) throw new ApiError(404, "rate_plan_not_found");
        assert(
          body.min_stay >= plan.rows[0].min_nights,
          "below_rate_plan_minimum",
        );
        for (const day of dates)
          await db.query(
            `INSERT INTO selling_rules(property_id,rate_plan_id,stay_date,stop_sell,closed_to_arrival,closed_to_departure,min_stay,max_stay)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(rate_plan_id,stay_date) DO UPDATE SET
          stop_sell=$4,closed_to_arrival=$5,closed_to_departure=$6,min_stay=$7,max_stay=$8,updated_at=now()`,
            [
              propertyId,
              planId,
              day,
              body.stop_sell,
              body.closed_to_arrival,
              body.closed_to_departure,
              body.min_stay,
              body.max_stay,
            ],
          );
        await event(
          db,
          propertyId,
          subject,
          "restrictions",
          "success",
          "selling_rules_saved",
        );
        await audit(
          db,
          propertyId,
          subject,
          "channels.selling_rules",
          "rate_plan",
          planId,
        );
      });
      return send(res, 200, { saved_dates: dates.length });
    }
    if (
      req.method === "GET" &&
      action === "performance" &&
      parts.length === 5
    ) {
      const { from, to, days } = range(url);
      const results = await pool.query(
        `SELECT r.source,COUNT(DISTINCT r.id)::int AS reservations,COUNT(*)::int AS room_nights,
        COALESCE(SUM(COALESCE(n.rate_tzs,r.nightly_rate_tzs)),0)::text AS revenue_tzs
        FROM reservations r CROSS JOIN LATERAL generate_series(GREATEST(r.arrival,$2::date)::timestamp,
        (LEAST(r.departure,$3::date)-1)::timestamp,interval '1 day') d(stay_date)
        LEFT JOIN reservation_nights n ON n.reservation_id=r.id AND n.stay_date=d.stay_date::date
        WHERE r.property_id=$1 AND r.status<>'cancelled' AND r.arrival<$3 AND r.departure>$2
        GROUP BY r.source ORDER BY SUM(COALESCE(n.rate_tzs,r.nightly_rate_tzs)) DESC`,
        [propertyId, from, to],
      );
      const count = (
        await pool.query(
          "SELECT COUNT(*)::int AS rooms FROM rooms WHERE property_id=$1",
          [propertyId],
        )
      ).rows[0].rooms;
      const cancelled = (
        await pool.query(
          `SELECT COUNT(*)::int AS total,COUNT(*) FILTER(WHERE status='cancelled')::int AS cancelled
        FROM reservations WHERE property_id=$1 AND arrival>=$2 AND arrival<$3`,
          [propertyId, from, to],
        )
      ).rows[0];
      const roomNights = results.rows.reduce((s, r) => s + r.room_nights, 0),
        revenue = results.rows.reduce((s, r) => s + Number(r.revenue_tzs), 0);
      return send(res, 200, {
        from,
        to,
        sources: results.rows,
        room_nights: roomNights,
        capacity_nights: count * days.length,
        revenue_tzs: revenue,
        adr_tzs: roomNights ? Math.round(revenue / roomNights) : 0,
        revpar_tzs: count ? Math.round(revenue / (count * days.length)) : 0,
        occupancy: count ? roomNights / (count * days.length) : 0,
        cancelled: cancelled.cancelled,
        arrival_reservations: cancelled.total,
        basis:
          "Booked room revenue by stay date, before commissions and taxes. Capacity uses current room inventory. Cancellation count uses arrivals in the selected period.",
      });
    }
    throw new ApiError(404, "not_found");
  };
}
