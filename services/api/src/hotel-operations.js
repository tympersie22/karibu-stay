// Operational extensions keep property scope and authorization in the API, never in the browser.
import { randomUUID, timingSafeEqual } from "node:crypto";
import { checkSellingRules } from "./channel-domain.js";
import {
  settlement,
  exchangeRate,
  supportedCurrencies,
  originalAmount,
  decimalUnits,
  decimalString,
  roundRatio,
  documentAmount,
} from "./money.js";
export function createHotelOperations({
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
}) {
  const nightsBetween = (arrival, departure) => {
    const nights = (Date.parse(departure) - Date.parse(arrival)) / 86400000;
    assert(
      Number.isInteger(nights) && nights >= 1 && nights <= 365,
      "invalid_dates",
    );
    return nights;
  };
  const period = (url) => {
    const from = date(url.searchParams.get("from")),
      to = date(url.searchParams.get("to"));
    assert(
      from < to && (Date.parse(to) - Date.parse(from)) / 86400000 <= 366,
      "invalid_range",
    );
    return [from, to];
  };
  const emailAddress = (value) => {
    const email = text(value, 3, 254).toLowerCase();
    assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "invalid_email");
    return email;
  };
  const activeMaintenance = async (db, propertyId, roomId) => {
    const found = await db.query(
      `SELECT 1 FROM maintenance_tickets
      WHERE property_id = $1 AND room_id = $2 AND status <> 'resolved' LIMIT 1`,
      [propertyId, roomId],
    );
    return found.rowCount > 0;
  };
  async function quoteRoom(
    db,
    propertyId,
    roomId,
    arrival,
    departure,
    publicOnly = false,
    planId = null,
  ) {
    const nights = nightsBetween(arrival, departure);
    const room = (
      await db.query(`SELECT * FROM rooms WHERE id = $1 AND property_id = $2`, [
        roomId,
        propertyId,
      ])
    ).rows[0];
    if (!room) throw new ApiError(404, "room_not_found");
    if (
      room.blocked_reason ||
      (await activeMaintenance(db, propertyId, roomId))
    )
      throw new ApiError(409, "room_blocked");
    const overlap = await db.query(
      `SELECT 1 FROM reservations WHERE room_id = $1
      AND status <> 'cancelled' AND arrival < $3 AND departure > $2 LIMIT 1`,
      [roomId, arrival, departure],
    );
    if (overlap.rowCount) throw new ApiError(409, "room_unavailable");
    const plans =
      publicOnly || planId
        ? await db.query(
            `SELECT * FROM rate_plans WHERE property_id = $1 AND room_type = $2
      AND active AND ($3::uuid IS NULL OR id = $3)
      AND ($4::boolean = false OR public_visible = true)
      ORDER BY created_at, id LIMIT 1`,
            [propertyId, room.room_type, planId, publicOnly],
          )
        : { rows: [] };
    const plan = plans.rows[0];
    if ((publicOnly || planId) && !plan)
      throw new ApiError(409, "rate_unavailable");
    if (plan && nights < plan.min_nights)
      throw new ApiError(409, "minimum_stay");
    if (plan) {
      const rules = (
        await db.query(
          `SELECT stay_date::text,stop_sell,closed_to_arrival,closed_to_departure,min_stay,max_stay
        FROM selling_rules WHERE rate_plan_id=$1 AND stay_date >= $2 AND stay_date <= $3`,
          [plan.id, arrival, departure],
        )
      ).rows;
      const reason = checkSellingRules(rules, arrival, departure);
      if (reason) throw new ApiError(409, reason);
    }
    const overrides = plan
      ? (
          await db.query(
            `SELECT stay_date::text, nightly_rate_tzs FROM rate_calendar
      WHERE rate_plan_id = $1 AND stay_date >= $2 AND stay_date < $3`,
            [plan.id, arrival, departure],
          )
        ).rows
      : [];
    const byDate = new Map(
      overrides.map((row) => [row.stay_date, Number(row.nightly_rate_tzs)]),
    );
    const daily = Array.from({ length: nights }, (_, index) => {
      const stayDate = new Date(Date.parse(arrival) + index * 86400000)
        .toISOString()
        .slice(0, 10);
      return {
        stay_date: stayDate,
        rate_tzs:
          byDate.get(stayDate) ??
          Number(plan?.nightly_rate_tzs ?? room.nightly_rate_tzs),
      };
    });
    const total = daily.reduce((sum, row) => sum + row.rate_tzs, 0);
    assert(Number.isSafeInteger(total) && total > 0, "invalid_amount");
    return { room, plan, daily, total_tzs: total, nights };
  }
  async function createReservation(
    db,
    {
      propertyId,
      roomId,
      guestName,
      guestEmail,
      arrival,
      departure,
      adults,
      source,
      locale,
      requestKey,
      subject,
      quote,
      nightlyOverride,
    },
  ) {
    const nightly = nightlyOverride ?? quote.daily[0].rate_tzs;
    const total = nightlyOverride
      ? nightlyOverride * quote.nights
      : quote.total_tzs;
    assert(Number.isSafeInteger(total) && total > 0, "invalid_amount");
    const next = (
      await db.query(
        `INSERT INTO reservations
      (property_id, room_id, guest_name, guest_email, arrival, departure, adults, source, guest_locale, nightly_rate_tzs, rate_plan_id, request_key)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
        [
          propertyId,
          roomId,
          guestName,
          guestEmail,
          arrival,
          departure,
          adults,
          source,
          locale,
          nightly,
          nightlyOverride ? null : (quote.plan?.id ?? null),
          requestKey,
        ],
      )
    ).rows[0];
    const daily = nightlyOverride
      ? quote.daily.map((row) => ({ ...row, rate_tzs: nightlyOverride }))
      : quote.daily;
    for (const row of daily)
      await db.query(
        `INSERT INTO reservation_nights
      (reservation_id, stay_date, rate_plan_id, rate_tzs) VALUES ($1,$2,$3,$4)`,
        [
          next.id,
          row.stay_date,
          nightlyOverride ? null : (quote.plan?.id ?? null),
          row.rate_tzs,
        ],
      );
    await db.query(
      `INSERT INTO folio_entries (property_id, reservation_id, kind, amount_tzs, description, created_by_subject)
      VALUES ($1,$2,'room_charge',$3,$4,$5)`,
      [propertyId, next.id, total, `${quote.nights} night(s)`, subject],
    );
    await audit(
      db,
      propertyId,
      subject,
      "reservation.created",
      "reservation",
      next.id,
    );
    return next;
  }
  async function handlePublic(req, res, url) {
    const parts = url.pathname.split("/").filter(Boolean);
    if (
      parts[0] !== "v1" ||
      parts[1] !== "public" ||
      parts[2] !== "sites" ||
      parts.length < 4
    )
      return false;
    const slug = text(parts[3], 1, 100);
    assert(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug), "invalid_slug");
    const site = (
      await pool.query(
        `SELECT s.*, p.name, p.jurisdiction, p.is_reference FROM public_sites s
      JOIN properties p ON p.id = s.property_id WHERE s.slug = $1 AND s.published`,
        [slug],
      )
    ).rows[0];
    if (!site) throw new ApiError(404, "site_not_found");
    if (req.method === "GET" && parts.length === 4) {
      const types = await pool.query(
        `SELECT DISTINCT rp.room_type, MIN(rp.nightly_rate_tzs) AS from_tzs
        FROM rate_plans rp JOIN rooms rm ON rm.property_id = rp.property_id AND rm.room_type = rp.room_type
        WHERE rp.property_id = $1 AND rp.active AND rp.public_visible AND rm.blocked_reason IS NULL
        GROUP BY rp.room_type ORDER BY rp.room_type`,
        [site.property_id],
      );
      return send(res, 200, {
        site: {
          name: site.name,
          slug,
          jurisdiction: site.jurisdiction,
          is_reference: site.is_reference,
          tagline_en: site.tagline_en,
          tagline_sw: site.tagline_sw,
          description_en: site.description_en,
          description_sw: site.description_sw,
          contact_email: site.contact_email,
          booking_enabled:
            site.booking_enabled &&
            (process.env.PUBLIC_INQUIRIES_ENABLED === "true" ||
              (site.is_reference &&
                site.property_id === process.env.REFERENCE_PROPERTY_ID)),
          room_types: types.rows,
        },
      });
    }
    if (
      !site.booking_enabled ||
      !(
        process.env.PUBLIC_INQUIRIES_ENABLED === "true" ||
        (site.is_reference &&
          site.property_id === process.env.REFERENCE_PROPERTY_ID)
      )
    )
      throw new ApiError(404, "not_found");
    if (
      req.method === "GET" &&
      parts.length === 5 &&
      parts[4] === "availability"
    ) {
      const arrival = date(url.searchParams.get("arrival")),
        departure = date(url.searchParams.get("departure"));
      nightsBetween(arrival, departure);
      const today = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Africa/Dar_es_Salaam",
      }).format(new Date());
      assert(
        arrival >= today &&
          Date.parse(arrival) <= Date.parse(today) + 366 * 86400000,
        "invalid_dates",
      );
      const rooms = (
        await pool.query(
          "SELECT id FROM rooms WHERE property_id = $1 ORDER BY number LIMIT 200",
          [site.property_id],
        )
      ).rows;
      const offers = [];
      for (const room of rooms) {
        try {
          const quote = await quoteRoom(
            pool,
            site.property_id,
            room.id,
            arrival,
            departure,
            true,
          );
          offers.push({
            room_id: room.id,
            room_type: quote.room.room_type,
            rate_plan_id: quote.plan.id,
            rate_plan_name: quote.plan.name,
            total_tzs: quote.total_tzs,
            nights: quote.nights,
          });
        } catch (error) {
          if (
            !(error instanceof ApiError) ||
            ![
              "room_unavailable",
              "room_blocked",
              "rate_unavailable",
              "minimum_stay",
              "maximum_stay",
              "stop_sell",
              "closed_to_arrival",
              "closed_to_departure",
            ].includes(error.code)
          )
            throw error;
        }
      }
      return send(res, 200, { offers });
    }
    if (
      req.method === "POST" &&
      parts.length === 5 &&
      parts[4] === "inquiries"
    ) {
      const proxyToken = process.env.PUBLIC_BOOKING_PROXY_TOKEN;
      if (
        !proxyToken ||
        !req.headers["x-public-booking-token"] ||
        Buffer.byteLength(req.headers["x-public-booking-token"]) !==
          Buffer.byteLength(proxyToken) ||
        !timingSafeEqual(
          Buffer.from(req.headers["x-public-booking-token"]),
          Buffer.from(proxyToken),
        )
      ) {
        throw new ApiError(403, "booking_proxy_required");
      }
      const body = await json(req);
      assert(!body.website, "invalid_input"); // Honeypot; the public form never asks for a website.
      const requestKey = id(req.headers["idempotency-key"]);
      const arrival = date(body.arrival),
        departure = date(body.departure);
      const today = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Africa/Dar_es_Salaam",
      }).format(new Date());
      assert(
        arrival >= today &&
          Date.parse(arrival) <= Date.parse(today) + 366 * 86400000,
        "invalid_dates",
      );
      const roomId = id(body.room_id),
        guestName = text(body.guest_name, 2, 200);
      const guestEmail = emailAddress(body.guest_email);
      if (site.is_reference)
        assert(guestEmail.endsWith(".example"), "reference_email_required");
      const adults = body.adults;
      assert(Number.isInteger(adults) && adults >= 1 && adults <= 20);
      const locale = choice(body.guest_locale ?? "en", ["en", "sw"]);
      const planId = id(body.rate_plan_id);
      const result = await tx(async (db) => {
        const previous = (
          await db.query(
            `SELECT id,status,quoted_total_tzs,room_id,rate_plan_id,
          arrival::text,departure::text,adults,guest_name,guest_email,guest_locale
          FROM booking_inquiries WHERE property_id=$1 AND request_key=$2 FOR UPDATE`,
            [site.property_id, requestKey],
          )
        ).rows[0];
        if (previous) {
          if (
            previous.room_id !== roomId ||
            previous.rate_plan_id !== planId ||
            previous.arrival !== arrival ||
            previous.departure !== departure ||
            previous.adults !== adults ||
            previous.guest_name !== guestName ||
            previous.guest_email !== guestEmail ||
            previous.guest_locale !== locale
          )
            throw new ApiError(409, "request_key_reused");
          return {
            inquiry: {
              id: previous.id,
              status: previous.status,
              quoted_total_tzs: previous.quoted_total_tzs,
            },
            replayed: true,
          };
        }
        const quote = await quoteRoom(
          db,
          site.property_id,
          roomId,
          arrival,
          departure,
          true,
          planId,
        );
        const next = (
          await db.query(
            `INSERT INTO booking_inquiries
          (property_id, room_id, rate_plan_id, arrival, departure, adults, quoted_total_tzs,
           guest_name, guest_email, guest_locale, request_key)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
          RETURNING id, status, quoted_total_tzs`,
            [
              site.property_id,
              roomId,
              quote.plan.id,
              arrival,
              departure,
              adults,
              quote.total_tzs,
              guestName,
              guestEmail,
              locale,
              requestKey,
            ],
          )
        ).rows[0];
        return { inquiry: next, replayed: false };
      });
      return send(res, result.replayed ? 200 : 201, {
        inquiry: result.inquiry,
        message: "Request received; no room is held until the hotel confirms.",
      });
    }
    throw new ApiError(404, "not_found");
  }
  async function handleStaff(req, res, url, parts, propertyId, subject) {
    const resource = parts[3];
    if (resource === "quote" && req.method === "GET" && parts.length === 4) {
      await access(pool, propertyId, subject, "desk");
      const roomId = id(url.searchParams.get("room_id"));
      const arrival = date(url.searchParams.get("arrival")),
        departure = date(url.searchParams.get("departure"));
      const planId = url.searchParams.get("rate_plan_id");
      const quote = await quoteRoom(
        pool,
        propertyId,
        roomId,
        arrival,
        departure,
        false,
        planId ? id(planId) : null,
      );
      return send(res, 200, {
        quote: {
          total_tzs: quote.total_tzs,
          nights: quote.nights,
          daily: quote.daily,
          rate_plan_id: quote.plan?.id ?? null,
        },
      });
    }
    if (resource === "rates") {
      if (req.method === "GET" && parts.length === 4) {
        await access(pool, propertyId, subject, "read");
        const plans = await pool.query(
          "SELECT * FROM rate_plans WHERE property_id = $1 ORDER BY room_type, name",
          [propertyId],
        );
        const calendar = await pool.query(
          `SELECT c.rate_plan_id, c.stay_date::text, c.nightly_rate_tzs
          FROM rate_calendar c JOIN rate_plans p ON p.id = c.rate_plan_id
          WHERE p.property_id = $1 AND c.stay_date >= CURRENT_DATE ORDER BY c.stay_date LIMIT 500`,
          [propertyId],
        );
        return send(res, 200, { plans: plans.rows, calendar: calendar.rows });
      }
      if (req.method === "POST" && parts.length === 4) {
        const body = await json(req);
        const name = text(body.name, 2, 100),
          roomType = text(body.room_type, 1, 100);
        const rate = amount(body.nightly_rate_tzs);
        const minNights = body.min_nights ?? 1;
        assert(
          Number.isInteger(minNights) && minNights >= 1 && minNights <= 30,
        );
        const plan = await tx(async (db) => {
          await access(db, propertyId, subject, "manage");
          const next = (
            await db.query(
              `INSERT INTO rate_plans
            (property_id, name, room_type, nightly_rate_tzs, min_nights, public_visible)
            VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
              [
                propertyId,
                name,
                roomType,
                rate,
                minNights,
                body.public_visible === true,
              ],
            )
          ).rows[0];
          await audit(
            db,
            propertyId,
            subject,
            "rate.created",
            "rate_plan",
            next.id,
          );
          return next;
        });
        return send(res, 201, { plan });
      }
      if (req.method === "PATCH" && parts.length === 5) {
        const planId = id(parts[4]),
          body = await json(req);
        assert(
          Object.keys(body).length > 0 &&
            Object.keys(body).every((key) =>
              [
                "name",
                "nightly_rate_tzs",
                "min_nights",
                "active",
                "public_visible",
              ].includes(key),
            ),
        );
        const plan = await tx(async (db) => {
          await access(db, propertyId, subject, "manage");
          const prior = (
            await db.query(
              "SELECT * FROM rate_plans WHERE id = $1 AND property_id = $2 FOR UPDATE",
              [planId, propertyId],
            )
          ).rows[0];
          if (!prior) throw new ApiError(404, "rate_not_found");
          const name =
            body.name === undefined ? prior.name : text(body.name, 2, 100);
          const rate =
            body.nightly_rate_tzs === undefined
              ? prior.nightly_rate_tzs
              : amount(body.nightly_rate_tzs);
          const min =
            body.min_nights === undefined ? prior.min_nights : body.min_nights;
          assert(Number.isInteger(min) && min >= 1 && min <= 30);
          assert(body.active === undefined || typeof body.active === "boolean");
          assert(
            body.public_visible === undefined ||
              typeof body.public_visible === "boolean",
          );
          const next = (
            await db.query(
              `UPDATE rate_plans SET name=$3, nightly_rate_tzs=$4, min_nights=$5,
            active=$6, public_visible=$7, updated_at=now() WHERE id=$1 AND property_id=$2 RETURNING *`,
              [
                planId,
                propertyId,
                name,
                rate,
                min,
                body.active ?? prior.active,
                body.public_visible ?? prior.public_visible,
              ],
            )
          ).rows[0];
          await audit(
            db,
            propertyId,
            subject,
            "rate.updated",
            "rate_plan",
            planId,
          );
          return next;
        });
        return send(res, 200, { plan });
      }
      if (
        req.method === "POST" &&
        parts.length === 6 &&
        parts[5] === "calendar"
      ) {
        const planId = id(parts[4]),
          body = await json(req);
        const stayDate = date(body.stay_date),
          rate = amount(body.nightly_rate_tzs);
        const row = await tx(async (db) => {
          await access(db, propertyId, subject, "manage");
          const found = await db.query(
            "SELECT 1 FROM rate_plans WHERE id=$1 AND property_id=$2",
            [planId, propertyId],
          );
          if (!found.rowCount) throw new ApiError(404, "rate_not_found");
          const next = (
            await db.query(
              `INSERT INTO rate_calendar (rate_plan_id, stay_date, nightly_rate_tzs)
            VALUES ($1,$2,$3) ON CONFLICT (rate_plan_id, stay_date) DO UPDATE SET nightly_rate_tzs=EXCLUDED.nightly_rate_tzs
            RETURNING rate_plan_id, stay_date::text, nightly_rate_tzs`,
              [planId, stayDate, rate],
            )
          ).rows[0];
          await audit(
            db,
            propertyId,
            subject,
            "rate.calendar.updated",
            "rate_plan",
            planId,
          );
          return next;
        });
        return send(res, 200, { date: row });
      }
    }
    if (resource === "maintenance") {
      if (req.method === "GET" && parts.length === 4) {
        await access(pool, propertyId, subject, "read");
        const tickets = await pool.query(
          `SELECT m.*, r.number AS room_number FROM maintenance_tickets m
          JOIN rooms r ON r.id=m.room_id WHERE m.property_id=$1 ORDER BY
          (m.status='resolved'), m.opened_at DESC LIMIT 300`,
          [propertyId],
        );
        return send(res, 200, { tickets: tickets.rows });
      }
      if (req.method === "POST" && parts.length === 4) {
        const body = await json(req);
        const roomId = id(body.room_id),
          title = text(body.title, 3, 120);
        const priority = choice(body.priority ?? "normal", [
          "low",
          "normal",
          "urgent",
        ]);
        const notes = body.notes == null ? "" : text(body.notes, 0, 1000);
        const ticket = await tx(async (db) => {
          await access(db, propertyId, subject, "manage");
          const room = await db.query(
            "SELECT 1 FROM rooms WHERE id=$1 AND property_id=$2",
            [roomId, propertyId],
          );
          if (!room.rowCount) throw new ApiError(404, "room_not_found");
          const next = (
            await db.query(
              `INSERT INTO maintenance_tickets (property_id,room_id,title,priority,notes,checklist)
            VALUES ($1,$2,$3,$4,$5,'[{"label":"Inspect and diagnose","done":false},{"label":"Complete repair","done":false},{"label":"Test and hand back to housekeeping","done":false}]'::jsonb) RETURNING *`,
              [propertyId, roomId, title, priority, notes],
            )
          ).rows[0];
          await audit(
            db,
            propertyId,
            subject,
            "maintenance.opened",
            "maintenance_ticket",
            next.id,
          );
          return next;
        });
        return send(res, 201, { ticket });
      }
      if (req.method === "PATCH" && parts.length === 5) {
        const ticketId = id(parts[4]),
          body = await json(req);
        assert(Object.keys(body).length === 1 && body.status);
        const status = choice(body.status, ["open", "in_progress", "resolved"]);
        const ticket = await tx(async (db) => {
          await access(db, propertyId, subject, "manage");
          const prior = (
            await db.query(
              "SELECT * FROM maintenance_tickets WHERE id=$1 AND property_id=$2 FOR UPDATE",
              [ticketId, propertyId],
            )
          ).rows[0];
          if (!prior) throw new ApiError(404, "maintenance_not_found");
          if (prior.status === "resolved")
            throw new ApiError(409, "invalid_status");
          if (
            status === "resolved" &&
            (Number(prior.requested_extra_tzs) > 0 ||
              prior.checklist?.some((item) => !item.done))
          )
            throw new ApiError(409, "work_incomplete");
          const next = (
            await db.query(
              `UPDATE maintenance_tickets SET status=$3,
            resolved_at=CASE WHEN $3='resolved' THEN now() ELSE NULL END
            WHERE id=$1 AND property_id=$2 RETURNING *`,
              [ticketId, propertyId, status],
            )
          ).rows[0];
          if (status === "resolved")
            await db.query(
              "UPDATE rooms SET housekeeping_status='inspect' WHERE id=$1 AND property_id=$2",
              [prior.room_id, propertyId],
            );
          await db.query(
            "INSERT INTO maintenance_events(ticket_id,action,note,actor_subject) VALUES($1,$2,$3,$4)",
            [
              ticketId,
              status,
              status === "resolved"
                ? "Repair complete. Room returned for housekeeping inspection."
                : `Status changed to ${status}`,
              subject,
            ],
          );
          await audit(
            db,
            propertyId,
            subject,
            "maintenance.updated",
            "maintenance_ticket",
            ticketId,
          );
          return next;
        });
        return send(res, 200, { ticket });
      }
    }
    if (resource === "reservations" && parts.length === 6) {
      const reservationId = id(parts[4]);
      if (req.method === "POST" && parts[5] === "refunds") {
        const body = await json(req),
          requestKey = id(req.headers["idempotency-key"]);
        const paymentId = id(body.payment_entry_id);
        const reason = text(body.reason, 3, 300),
          reference = text(body.reference, 1, 100);
        const result = await tx(async (db) => {
          await access(db, propertyId, subject, "finance");
          const current = await lockedReservation(
            db,
            propertyId,
            reservationId,
          );
          const payment = (
            await db.query(
              `SELECT * FROM folio_entries WHERE id=$1 AND reservation_id=$2
            AND property_id=$3 AND kind='payment' FOR UPDATE`,
              [paymentId, reservationId, propertyId],
            )
          ).rows[0];
          if (!payment) throw new ApiError(404, "payment_not_found");
          const currency = payment.settlement_currency;
          assert(
            body.currency === undefined || body.currency === currency,
            "refund_currency_mismatch",
          );
          assert(
            body.tzs_per_unit === undefined ||
              exchangeRate(currency, body.tzs_per_unit, assert) ===
                payment.tzs_per_unit,
            "refund_rate_mismatch",
          );
          const refund = settlement(
            { ...body, currency, tzs_per_unit: payment.tzs_per_unit },
            { assert, choice, amount },
          );
          const previous = (
            await db.query(
              `SELECT f.*,r.payment_entry_id,r.reason FROM folio_entries f
            JOIN refund_records r ON r.refund_entry_id=f.id WHERE f.property_id=$1 AND f.request_key=$2`,
              [propertyId, requestKey],
            )
          ).rows[0];
          if (previous) {
            if (
              previous.reservation_id !== reservationId ||
              previous.payment_entry_id !== paymentId ||
              originalAmount(previous) !== refund.originalAmount ||
              previous.settlement_currency !== currency ||
              previous.reason !== reason ||
              previous.external_reference !== reference
            )
              throw new ApiError(409, "request_key_reused");
            return { entry: previous, replayed: true };
          }
          const refunded = (
            await db.query(
              `SELECT COALESCE(SUM(f.amount_tzs),0) AS amount_tzs,
            COALESCE(SUM(COALESCE(f.original_amount,f.amount_tzs::numeric)),0) AS original_amount
            FROM refund_records r JOIN folio_entries f ON f.id=r.refund_entry_id WHERE r.payment_entry_id=$1`,
              [paymentId],
            )
          ).rows[0];
          const paidMinor = decimalUnits(
            originalAmount(payment).slice(1),
            2,
            assert,
          );
          const priorMinor = decimalUnits(refunded.original_amount, 2, assert);
          if (priorMinor + refund.minorUnits > paidMinor)
            throw new ApiError(409, "refund_exceeds_payment");
          // Allocate the original booked TZS value cumulatively, so a full refund reverses it exactly.
          const value = amount(
            Number(
              roundRatio(
                -BigInt(payment.amount_tzs) * (priorMinor + refund.minorUnits),
                paidMinor,
              ) - BigInt(refunded.amount_tzs),
            ),
          );
          const entry = (
            await db.query(
              `INSERT INTO folio_entries
            (property_id,reservation_id,kind,amount_tzs,description,payment_method,external_reference,created_by_subject,request_key,
              settlement_currency,original_amount,tzs_per_unit)
            VALUES ($1,$2,'refund',$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
              [
                propertyId,
                reservationId,
                value,
                `External refund: ${reason}`,
                payment.payment_method,
                reference,
                subject,
                requestKey,
                currency,
                refund.originalAmount,
                payment.tzs_per_unit,
              ],
            )
          ).rows[0];
          const record = (
            await db.query(
              `INSERT INTO refund_records (property_id,payment_entry_id,refund_entry_id,reason)
            VALUES ($1,$2,$3,$4) RETURNING *`,
              [propertyId, paymentId, entry.id, reason],
            )
          ).rows[0];
          if (current.status === "departed") {
            const charges = await db.query(
              `SELECT COALESCE(SUM(amount_tzs),0) AS total FROM folio_entries
              WHERE reservation_id=$1 AND kind NOT IN ('payment','refund')`,
              [reservationId],
            );
            if (value > Number(charges.rows[0].total))
              throw new ApiError(409, "refund_exceeds_charge");
            await db.query(
              `INSERT INTO folio_entries
              (property_id,reservation_id,kind,amount_tzs,description,created_by_subject)
              VALUES ($1,$2,'adjustment',$3,$4,$5)`,
              [
                propertyId,
                reservationId,
                -value,
                `Post-stay refund adjustment: ${reason}`,
                subject,
              ],
            );
          }
          await audit(
            db,
            propertyId,
            subject,
            "refund.recorded",
            "reservation",
            reservationId,
          );
          return { entry, record, replayed: false };
        });
        return send(res, result.replayed ? 200 : 201, result);
      }
      if (req.method === "POST" && parts[5] === "rate-adjustments") {
        const body = await json(req),
          requestKey = id(req.headers["idempotency-key"]);
        assert(
          Number.isSafeInteger(body.delta_tzs) &&
            body.delta_tzs !== 0 &&
            Math.abs(body.delta_tzs) <= 100000000000,
        );
        const reason = text(body.reason, 3, 300);
        const entry = await tx(async (db) => {
          await access(db, propertyId, subject, "manage");
          const current = await lockedReservation(
            db,
            propertyId,
            reservationId,
          );
          if (current.status !== "reserved")
            throw new ApiError(409, "invalid_status");
          const charges = await db.query(
            `SELECT COALESCE(SUM(amount_tzs),0) AS total FROM folio_entries
            WHERE reservation_id=$1 AND kind NOT IN ('payment','refund')`,
            [reservationId],
          );
          if (Number(charges.rows[0].total) + body.delta_tzs < 0)
            throw new ApiError(409, "adjustment_exceeds_charge");
          const next = (
            await db.query(
              `INSERT INTO folio_entries
            (property_id,reservation_id,kind,amount_tzs,description,created_by_subject,request_key)
            VALUES ($1,$2,'adjustment',$3,$4,$5,$6) RETURNING *`,
              [
                propertyId,
                reservationId,
                body.delta_tzs,
                `Rate adjustment: ${reason}`,
                subject,
                requestKey,
              ],
            )
          ).rows[0];
          await audit(
            db,
            propertyId,
            subject,
            "reservation.rate_adjusted",
            "reservation",
            reservationId,
          );
          return next;
        });
        return send(res, 201, { entry });
      }
      if (parts[5] === "documents") {
        if (req.method === "GET") {
          await access(pool, propertyId, subject, "reservations");
          const exists = await pool.query(
            "SELECT 1 FROM reservations WHERE id=$1 AND property_id=$2",
            [reservationId, propertyId],
          );
          if (!exists.rowCount)
            throw new ApiError(404, "reservation_not_found");
          const documents = await pool.query(
            `SELECT id, kind, document_number, locale, snapshot, created_at
            FROM commercial_documents WHERE property_id=$1 AND reservation_id=$2 ORDER BY created_at DESC`,
            [propertyId, reservationId],
          );
          return send(res, 200, { documents: documents.rows });
        }
        if (req.method === "POST") {
          const body = await json(req),
            kind = choice(body.kind, ["statement", "pro_forma", "invoice"]);
          const locale = choice(body.locale ?? "en", ["en", "sw"]);
          const currency = choice(body.currency ?? "TZS", supportedCurrencies);
          const rate = exchangeRate(currency, body.tzs_per_unit, assert);
          const requestKey = req.headers["idempotency-key"]
            ? id(req.headers["idempotency-key"])
            : null;
          const document = await tx(async (db) => {
            const property = await access(db, propertyId, subject, "finance");
            const reservation = await lockedReservation(
              db,
              propertyId,
              reservationId,
            );
            if (requestKey) {
              const previous = (
                await db.query(
                  `SELECT * FROM commercial_documents WHERE property_id=$1 AND request_key=$2`,
                  [propertyId, requestKey],
                )
              ).rows[0];
              if (previous) {
                if (
                  previous.reservation_id !== reservationId ||
                  previous.kind !== kind ||
                  previous.locale !== locale ||
                  (previous.snapshot.currency ?? "TZS") !== currency ||
                  (previous.snapshot.tzs_per_unit ?? "1.000000") !== rate
                )
                  throw new ApiError(409, "request_key_reused");
                return previous;
              }
            }
            const entries = (
              await db.query(
                `SELECT id,kind,amount_tzs,description,payment_method,external_reference,created_at,
                settlement_currency,COALESCE(original_amount,amount_tzs::numeric) AS original_amount,tzs_per_unit
              FROM folio_entries WHERE reservation_id=$1 ORDER BY created_at,id`,
                [reservationId],
              )
            ).rows;
            const convertedEntries = entries.map((entry) => ({
              ...entry,
              amount_document: documentAmount(entry.amount_tzs, rate, assert),
            }));
            // Keep the converted ledger balance exact and make printed lines add up with an explicit rounding line.
            const balanceMinor = convertedEntries.reduce((total, entry) => {
              const raw = entry.amount_document;
              return (
                total +
                (raw.startsWith("-")
                  ? -decimalUnits(raw.slice(1), 2, assert)
                  : decimalUnits(raw, 2, assert))
              );
            }, 0n);
            const balanceDocument = documentAmount(
              reservation.balance_tzs,
              rate,
              assert,
            );
            const balanceNegative = balanceDocument.startsWith("-");
            const exactBalanceMinor =
              (balanceNegative ? -1n : 1n) *
              decimalUnits(
                balanceNegative ? balanceDocument.slice(1) : balanceDocument,
                2,
                assert,
              );
            if (exactBalanceMinor !== balanceMinor)
              convertedEntries.push({
                id: "currency-rounding",
                kind: "adjustment",
                amount_tzs: "0",
                amount_document: decimalString(
                  exactBalanceMinor - balanceMinor,
                  2,
                ),
                description:
                  locale === "sw"
                    ? "Marekebisho ya kuzungusha sarafu"
                    : "Currency rounding adjustment",
                payment_method: null,
                external_reference: null,
                created_at: new Date().toISOString(),
              });
            const snapshot = {
              currency,
              tzs_per_unit: rate,
              rate_set_at: new Date().toISOString(),
              balance_document: balanceDocument,
              property_name: property.name,
              jurisdiction: property.jurisdiction,
              reservation: {
                id: reservation.id,
                guest_name: reservation.guest_name,
                arrival: reservation.arrival,
                departure: reservation.departure,
                status: reservation.status,
              },
              entries: convertedEntries,
              balance_tzs: reservation.balance_tzs,
              notice:
                locale === "sw"
                  ? "Rekodi ya biashara pekee. Si ankara ya kodi, risiti ya EFD, au uthibitisho wa malipo ya kodi."
                  : "Commercial record only. Not a tax invoice, EFD receipt, or proof of tax payment.",
            };
            const next = (
              await db.query(
                `INSERT INTO commercial_documents
              (property_id,reservation_id,kind,locale,snapshot,created_by_subject,request_key)
              VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
                [
                  propertyId,
                  reservationId,
                  kind,
                  locale,
                  JSON.stringify(snapshot),
                  subject,
                  requestKey,
                ],
              )
            ).rows[0];
            await audit(
              db,
              propertyId,
              subject,
              "document.created",
              "commercial_document",
              next.id,
            );
            return next;
          });
          return send(res, 201, { document });
        }
      }
    }
    if (resource === "reconciliation") {
      if (req.method === "GET" && parts.length === 4) {
        await access(pool, propertyId, subject, "finance");
        const batches = await pool.query(
          `SELECT b.*, COUNT(l.id)::int AS lines,
          COUNT(l.id) FILTER (WHERE l.result='matched')::int AS matched,
          COUNT(l.id) FILTER (WHERE l.result<>'matched')::int AS exceptions
          FROM reconciliation_batches b LEFT JOIN reconciliation_lines l ON l.batch_id=b.id
          WHERE b.property_id=$1 GROUP BY b.id ORDER BY b.created_at DESC LIMIT 50`,
          [propertyId],
        );
        return send(res, 200, { batches: batches.rows });
      }
      if (req.method === "GET" && parts.length === 5) {
        await access(pool, propertyId, subject, "finance");
        const batchId = id(parts[4]);
        const found = await pool.query(
          "SELECT * FROM reconciliation_batches WHERE id=$1 AND property_id=$2",
          [batchId, propertyId],
        );
        if (!found.rowCount) throw new ApiError(404, "batch_not_found");
        const lines = await pool.query(
          "SELECT * FROM reconciliation_lines WHERE batch_id=$1 ORDER BY id",
          [batchId],
        );
        return send(res, 200, { batch: found.rows[0], lines: lines.rows });
      }
      if (req.method === "POST" && parts.length === 4) {
        const body = await json(req),
          provider = text(body.provider, 2, 100);
        const requestKey = id(req.headers["idempotency-key"]);
        assert(
          Array.isArray(body.lines) &&
            body.lines.length >= 1 &&
            body.lines.length <= 100,
        );
        const lines = body.lines.map((line) => {
          const currency = choice(line.currency ?? "TZS", supportedCurrencies);
          const signed = String(line.amount ?? line.amount_tzs ?? "");
          const negative = signed.startsWith("-");
          const movement = settlement(
            {
              currency,
              amount: negative ? signed.slice(1) : signed,
              tzs_per_unit: line.tzs_per_unit,
            },
            { assert, choice, amount },
          );
          return {
            reference: text(line.reference, 1, 100),
            method: choice(line.method, [
              "bank_transfer",
              "mobile_money",
              "card_external",
            ]),
            currency,
            originalAmount: `${negative ? "-" : ""}${movement.originalAmount}`,
            ledgerOriginalAmount: `${negative ? "" : "-"}${movement.originalAmount}`,
            amount_tzs: negative ? -movement.amountTzs : movement.amountTzs,
          };
        });
        const batch = await tx(async (db) => {
          await access(db, propertyId, subject, "finance");
          const next = (
            await db.query(
              `INSERT INTO reconciliation_batches
            (property_id,provider,request_key,created_by_subject) VALUES ($1,$2,$3,$4) RETURNING *`,
              [propertyId, provider, requestKey, subject],
            )
          ).rows[0];
          for (const line of lines) {
            const candidates = (
              await db.query(
                `SELECT f.id,f.amount_tzs, EXISTS(SELECT 1 FROM reconciliation_lines l WHERE l.matched_entry_id=f.id) AS used
              FROM folio_entries f WHERE f.property_id=$1 AND f.payment_method=$2
              AND f.external_reference=$3 AND f.settlement_currency=$4
              AND COALESCE(f.original_amount,f.amount_tzs::numeric)=$5::numeric AND f.kind IN ('payment','refund')`,
                [
                  propertyId,
                  line.method,
                  line.reference,
                  line.currency,
                  line.ledgerOriginalAmount,
                ],
              )
            ).rows;
            const result =
              candidates.length === 0
                ? "unmatched"
                : candidates.length > 1
                  ? "ambiguous"
                  : candidates[0].used
                    ? "already_matched"
                    : "matched";
            await db.query(
              `INSERT INTO reconciliation_lines
              (batch_id,external_reference,payment_method,amount_tzs,matched_entry_id,result,settlement_currency,original_amount)
              VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
              [
                next.id,
                line.reference,
                line.method,
                result === "matched"
                  ? -Number(candidates[0].amount_tzs)
                  : line.amount_tzs,
                result === "matched" ? candidates[0].id : null,
                result,
                line.currency,
                line.originalAmount,
              ],
            );
          }
          await audit(
            db,
            propertyId,
            subject,
            "reconciliation.imported",
            "reconciliation_batch",
            next.id,
          );
          return next;
        });
        return send(res, 201, { batch });
      }
    }
    if (resource === "ota-imports") {
      if (req.method === "GET" && parts.length === 4) {
        await access(pool, propertyId, subject, "manage");
        const imports = await pool.query(
          `SELECT o.*, r.guest_name,r.arrival,r.departure FROM ota_imports o
          JOIN reservations r ON r.id=o.reservation_id WHERE o.property_id=$1
          ORDER BY o.imported_at DESC LIMIT 100`,
          [propertyId],
        );
        return send(res, 200, { imports: imports.rows });
      }
      if (req.method === "POST" && parts.length === 4) {
        const body = await json(req);
        assert(
          Array.isArray(body.rows) &&
            body.rows.length >= 1 &&
            body.rows.length <= 25,
        );
        await access(pool, propertyId, subject, "manage");
        const results = [];
        for (const raw of body.rows) {
          try {
            const source = choice(raw.source, ["booking_com", "other"]);
            const externalId = text(raw.external_id, 1, 100),
              roomNumber = text(raw.room_number, 1, 32);
            const arrival = date(raw.arrival),
              departure = date(raw.departure);
            const guestName = text(raw.guest_name, 2, 200);
            const guestEmail = raw.guest_email
              ? emailAddress(raw.guest_email)
              : null;
            const adults = raw.adults;
            assert(Number.isInteger(adults) && adults >= 1 && adults <= 20);
            const nightlyRate = amount(raw.nightly_rate_tzs);
            const result = await tx(async (db) => {
              const prior = await db.query(
                `SELECT reservation_id FROM ota_imports
                WHERE property_id=$1 AND source=$2 AND external_id=$3`,
                [propertyId, source, externalId],
              );
              if (prior.rowCount)
                return {
                  external_id: externalId,
                  status: "duplicate",
                  reservation_id: prior.rows[0].reservation_id,
                };
              const room = (
                await db.query(
                  "SELECT id FROM rooms WHERE property_id=$1 AND number=$2",
                  [propertyId, roomNumber],
                )
              ).rows[0];
              if (!room) throw new ApiError(404, "room_not_found");
              const quote = await quoteRoom(
                db,
                propertyId,
                room.id,
                arrival,
                departure,
              );
              const reservation = await createReservation(db, {
                propertyId,
                roomId: room.id,
                guestName,
                guestEmail,
                arrival,
                departure,
                adults,
                source,
                locale: choice(raw.guest_locale ?? "en", ["en", "sw"]),
                requestKey: randomUUID(),
                subject,
                quote,
                nightlyOverride: nightlyRate,
              });
              await db.query(
                `INSERT INTO ota_imports (property_id,source,external_id,reservation_id)
                VALUES ($1,$2,$3,$4)`,
                [propertyId, source, externalId, reservation.id],
              );
              await audit(
                db,
                propertyId,
                subject,
                "ota.imported",
                "reservation",
                reservation.id,
              );
              return {
                external_id: externalId,
                status: "imported",
                reservation_id: reservation.id,
              };
            });
            results.push(result);
          } catch (error) {
            if (error instanceof ApiError)
              results.push({
                external_id: String(raw?.external_id ?? ""),
                status: "rejected",
                reason: error.code,
              });
            else if (error.code === "23P01")
              results.push({
                external_id: String(raw?.external_id ?? ""),
                status: "rejected",
                reason: "room_unavailable",
              });
            else if (error.code === "23505")
              results.push({
                external_id: String(raw?.external_id ?? ""),
                status: "duplicate",
              });
            else throw error;
          }
        }
        return send(res, 200, { results });
      }
    }
    if (resource === "inquiries") {
      if (req.method === "GET" && parts.length === 4) {
        await access(pool, propertyId, subject, "desk");
        const inquiries = await pool.query(
          `SELECT i.*,r.number AS room_number FROM booking_inquiries i
          JOIN rooms r ON r.id=i.room_id WHERE i.property_id=$1 ORDER BY i.created_at DESC LIMIT 200`,
          [propertyId],
        );
        return send(res, 200, { inquiries: inquiries.rows });
      }
      if (
        req.method === "POST" &&
        parts.length === 6 &&
        ["confirm", "decline"].includes(parts[5])
      ) {
        const inquiryId = id(parts[4]),
          action = parts[5];
        const inquiry = await tx(async (db) => {
          await access(db, propertyId, subject, "desk");
          const current = (
            await db.query(
              "SELECT * FROM booking_inquiries WHERE id=$1 AND property_id=$2 FOR UPDATE",
              [inquiryId, propertyId],
            )
          ).rows[0];
          if (!current) throw new ApiError(404, "inquiry_not_found");
          if (current.status !== "new")
            throw new ApiError(409, "invalid_status");
          let reservationId = null;
          if (action === "confirm") {
            const arrival = current.arrival.toISOString().slice(0, 10),
              departure = current.departure.toISOString().slice(0, 10);
            const quote = await quoteRoom(
              db,
              propertyId,
              current.room_id,
              arrival,
              departure,
              true,
              current.rate_plan_id,
            );
            if (quote.total_tzs !== Number(current.quoted_total_tzs))
              throw new ApiError(409, "rate_changed");
            const reservation = await createReservation(db, {
              propertyId,
              roomId: current.room_id,
              guestName: current.guest_name,
              guestEmail: current.guest_email,
              arrival,
              departure,
              adults: current.adults,
              source: "direct",
              locale: current.guest_locale,
              requestKey: randomUUID(),
              subject,
              quote,
            });
            reservationId = reservation.id;
          }
          const next = (
            await db.query(
              `UPDATE booking_inquiries SET status=$3,reservation_id=$4
            WHERE id=$1 AND property_id=$2 RETURNING *`,
              [
                inquiryId,
                propertyId,
                action === "confirm" ? "confirmed" : "declined",
                reservationId,
              ],
            )
          ).rows[0];
          await audit(
            db,
            propertyId,
            subject,
            `inquiry.${action}`,
            "booking_inquiry",
            inquiryId,
          );
          return next;
        });
        return send(res, 200, { inquiry });
      }
    }
    if (resource === "public-site" && parts.length === 4) {
      if (req.method === "GET") {
        const property = await access(pool, propertyId, subject, "manage");
        const site =
          (
            await pool.query(
              "SELECT * FROM public_sites WHERE property_id=$1",
              [propertyId],
            )
          ).rows[0] ?? null;
        return send(res, 200, {
          site: site
            ? {
                ...site,
                preview_url: property.is_reference
                  ? process.env.REFERENCE_SITE_ORIGIN
                  : undefined,
              }
            : null,
        });
      }
      if (req.method === "POST") {
        const body = await json(req);
        const slug = text(body.slug, 1, 100);
        assert(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug), "invalid_slug");
        const taglineEn = text(body.tagline_en, 10, 160),
          taglineSw = text(body.tagline_sw, 10, 160);
        const descriptionEn = text(body.description_en, 20, 2000),
          descriptionSw = text(body.description_sw, 20, 2000);
        const email = emailAddress(body.contact_email);
        assert(
          body.published === undefined || typeof body.published === "boolean",
        );
        assert(
          body.booking_enabled === undefined ||
            typeof body.booking_enabled === "boolean",
        );
        if (
          (body.published || body.booking_enabled) &&
          process.env.PUBLIC_SITE_PUBLISHING_ENABLED !== "true" &&
          propertyId !== process.env.REFERENCE_PROPERTY_ID
        ) {
          throw new ApiError(409, "publishing_disabled");
        }
        const site = await tx(async (db) => {
          await access(db, propertyId, subject, "manage");
          const next = (
            await db.query(
              `INSERT INTO public_sites
            (property_id,slug,tagline_en,tagline_sw,description_en,description_sw,contact_email,published,booking_enabled)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (property_id) DO UPDATE SET
            slug=EXCLUDED.slug,tagline_en=EXCLUDED.tagline_en,tagline_sw=EXCLUDED.tagline_sw,
            description_en=EXCLUDED.description_en,description_sw=EXCLUDED.description_sw,
            contact_email=EXCLUDED.contact_email,published=EXCLUDED.published,
            booking_enabled=EXCLUDED.booking_enabled,updated_at=now() RETURNING *`,
              [
                propertyId,
                slug,
                taglineEn,
                taglineSw,
                descriptionEn,
                descriptionSw,
                email,
                body.published === true,
                body.booking_enabled === true,
              ],
            )
          ).rows[0];
          await audit(
            db,
            propertyId,
            subject,
            "public_site.updated",
            "property",
            propertyId,
          );
          return next;
        });
        return send(res, 200, { site });
      }
    }
    if (resource === "reports" && req.method === "GET" && parts.length === 5) {
      await access(pool, propertyId, subject, "finance");
      const [from, to] = period(url);
      if (parts[4] === "operations") {
        const occupancy = await pool.query(
          `SELECT COUNT(*)::int AS room_nights,
          COALESCE(SUM(n.rate_tzs),0) AS booked_room_revenue_tzs
          FROM reservation_nights n JOIN reservations r ON r.id=n.reservation_id
          WHERE r.property_id=$1 AND r.status<>'cancelled' AND n.stay_date >= $2 AND n.stay_date < $3`,
          [propertyId, from, to],
        );
        const legacy = await pool.query(
          `SELECT COALESCE(SUM((departure-arrival)*nightly_rate_tzs),0) AS revenue_tzs,
          COALESCE(SUM(departure-arrival),0)::int AS nights FROM reservations r
          WHERE property_id=$1 AND status<>'cancelled' AND arrival >= $2 AND departure <= $3
          AND NOT EXISTS (SELECT 1 FROM reservation_nights n WHERE n.reservation_id=r.id)`,
          [propertyId, from, to],
        );
        const payments = await pool.query(
          `SELECT kind, COALESCE(SUM(ABS(amount_tzs)),0) AS total_tzs,
          COUNT(*)::int AS count FROM folio_entries WHERE property_id=$1
          AND created_at >= $2::date AND created_at < $3::date AND kind IN ('payment','refund') GROUP BY kind`,
          [propertyId, from, to],
        );
        const currencyTotals = await pool.query(
          `SELECT kind,settlement_currency,SUM(ABS(COALESCE(original_amount,amount_tzs::numeric))) AS original_amount
          FROM folio_entries WHERE property_id=$1 AND created_at >= $2::date AND created_at < $3::date
          AND kind IN ('payment','refund') GROUP BY kind,settlement_currency ORDER BY settlement_currency,kind`,
          [propertyId, from, to],
        );
        const arrivals = await pool.query(
          `SELECT source, COUNT(*)::int AS count FROM reservations
          WHERE property_id=$1 AND status<>'cancelled' AND arrival >= $2 AND arrival < $3 GROUP BY source`,
          [propertyId, from, to],
        );
        const capacity = await pool.query(
          "SELECT COUNT(*)::int AS rooms FROM rooms WHERE property_id=$1",
          [propertyId],
        );
        const open = await pool.query(
          `SELECT COALESCE(SUM(balance),0) AS total_tzs FROM (
          SELECT SUM(f.amount_tzs) AS balance FROM folio_entries f JOIN reservations r ON r.id=f.reservation_id
          WHERE r.property_id=$1 AND r.status IN ('reserved','inhouse','cancelled')
          GROUP BY r.id) balances`,
          [propertyId],
        );
        return send(res, 200, {
          report: {
            from,
            to,
            room_nights: occupancy.rows[0].room_nights + legacy.rows[0].nights,
            room_capacity_nights:
              capacity.rows[0].rooms * nightsBetween(from, to),
            booked_room_revenue_tzs:
              Number(occupancy.rows[0].booked_room_revenue_tzs) +
              Number(legacy.rows[0].revenue_tzs),
            payment_totals: payments.rows,
            payment_currency_totals: currencyTotals.rows,
            arrivals_by_source: arrivals.rows,
            open_balance_tzs: open.rows[0].total_tzs,
            basis:
              "Booked room nights by stay date; cash movement by posting date. Excludes tax calculation.",
          },
        });
      }
      if (parts[4] === "fiscal-export") {
        const entries = await pool.query(
          `SELECT f.id,f.created_at,f.kind,f.amount_tzs,f.payment_method,
          f.settlement_currency,COALESCE(f.original_amount,f.amount_tzs::numeric) AS original_amount,f.tzs_per_unit,
          f.external_reference,f.description,r.id AS reservation_id,r.guest_name,r.arrival,r.departure
          FROM folio_entries f JOIN reservations r ON r.id=f.reservation_id
          WHERE f.property_id=$1 AND f.created_at >= $2::date AND f.created_at < $3::date
          ORDER BY f.created_at,f.id LIMIT 10001`,
          [propertyId, from, to],
        );
        if (entries.rows.length > 10000)
          throw new ApiError(409, "export_too_large");
        return send(res, 200, {
          from,
          to,
          entries: entries.rows,
          notice:
            "Accounting export only; not a tax invoice or fiscal receipt. Select a shorter date range if over 10000 rows.",
        });
      }
    }
    return false;
  }
  return {
    handlePublic,
    handleStaff,
    quoteRoom,
    createReservation,
    activeMaintenance,
  };
}
