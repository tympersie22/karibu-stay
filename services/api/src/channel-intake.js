import { randomUUID } from "node:crypto";
import { calendarDays } from "./channel-domain.js";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const str = (v, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");
const decimal = (v) =>
  typeof v === "string" && /^\d{1,12}(\.\d{1,2})?$/.test(v) ? v : null;
export function normalizeRevision(row, propertyId) {
  const a = row?.attributes;
  if (
    !a ||
    (a.property_id ?? row.relationships?.property?.data?.id) !== propertyId ||
    !uuid.test(row.id) ||
    !uuid.test(a.booking_id)
  )
    throw new Error("provider_property_mismatch");
  if (!Number.isFinite(Date.parse(a.inserted_at)))
    throw new Error("invalid_revision_timestamp");
  // Explicit allowlist. In particular, guarantee, card, attachments and arbitrary meta are never persisted.
  return {
    revision_id: row.id,
    booking_id: a.booking_id,
    inserted_at: new Date(a.inserted_at).toISOString(),
    reference: str(a.unique_id || a.ota_reservation_code || a.booking_id, 100),
    channel: str(a.ota_name, 80),
    status: ["new", "modified", "cancelled"].includes(a.status)
      ? a.status
      : "unsupported",
    currency: str(a.currency, 3),
    amount: decimal(a.amount),
    payment_collect: ["ota", "property"].includes(a.payment_collect)
      ? a.payment_collect
      : "unknown",
    payment_type: ["credit_card", "bank_transfer"].includes(a.payment_type)
      ? a.payment_type
      : "unknown",
    commission: decimal(a.ota_commission),
    customer: {
      name:
        [str(a.customer?.name, 100), str(a.customer?.surname, 100)]
          .filter(Boolean)
          .join(" ")
          .slice(0, 200) || "Channel guest",
      email: str(a.customer?.mail, 254) || null,
      locale: a.customer?.language === "sw" ? "sw" : "en",
    },
    rooms:
      Array.isArray(a.rooms) && a.rooms.length <= 100
        ? a.rooms.map((r) => ({
            room_type_id: uuid.test(r.room_type_id) ? r.room_type_id : null,
            rate_plan_id: uuid.test(r.rate_plan_id) ? r.rate_plan_id : null,
            arrival: str(r.checkin_date, 10),
            departure: str(r.checkout_date, 10),
            adults: r.occupancy?.adults,
            amount: decimal(r.amount),
            days: Object.fromEntries(
              Object.entries(r.days || {})
                .slice(0, 366)
                .map(([d, v]) => [str(d, 10), decimal(v)]),
            ),
          }))
        : [],
  };
}
const integerAmount = (v) => {
  const n = Number(v);
  if (!v || !Number.isSafeInteger(n) || n <= 0 || n > 100000000000)
    throw new Error("booking_amount_review");
  return n;
};
export function validateBooking(b) {
  if (b.status === "cancelled") return;
  if (!["new", "modified"].includes(b.status))
    throw new Error("booking_status_review");
  if (b.currency !== "TZS") throw new Error("booking_currency_review");
  if (!b.rooms.length) throw new Error("booking_rooms_missing");
  if (
    b.customer.name.trim().length < 2 ||
    (b.customer.email && b.customer.email.trim().length < 3)
  )
    throw new Error("booking_guest_review");
  let total = 0;
  for (const room of b.rooms) {
    if (!room.room_type_id || !room.rate_plan_id)
      throw new Error("booking_mapping_required");
    let dates;
    try {
      dates = calendarDays(room.arrival, room.departure);
    } catch {
      throw new Error("booking_dates_review");
    }
    if (!Number.isInteger(room.adults) || room.adults < 1 || room.adults > 20)
      throw new Error("booking_occupancy_review");
    const price = dates.reduce(
      (sum, d) => sum + integerAmount(room.days[d]),
      0,
    );
    if (price !== integerAmount(room.amount))
      throw new Error("booking_amount_review");
    total += price;
  }
  if (total !== integerAmount(b.amount))
    throw new Error("booking_amount_review");
}
export async function saveRevision(db, connection, row) {
  let b = normalizeRevision(row, connection.external_property_id);
  await db.query(
    `INSERT INTO channel_revisions(connection_id,revision_id,booking_id,provider_created_at,payload)
    VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
    [connection.id, b.revision_id, b.booking_id, b.inserted_at, b],
  );
  b = (
    await db.query(
      "SELECT payload FROM channel_revisions WHERE connection_id=$1 AND revision_id=$2",
      [connection.id, b.revision_id],
    )
  ).rows[0].payload;
  const prior = (
    await db.query(
      "SELECT * FROM channel_bookings WHERE connection_id=$1 AND booking_id=$2 FOR UPDATE",
      [connection.id, b.booking_id],
    )
  ).rows[0];
  if (
    prior &&
    (Date.parse(prior.provider_created_at) > Date.parse(b.inserted_at) ||
      (prior.revision_id === b.revision_id &&
        prior.state !== "needs_attention"))
  )
    return b;
  const salesHeld = async () =>
    (
      await db.query(
        "SELECT EXISTS(SELECT 1 FROM channel_bookings WHERE connection_id=$1 AND state='needs_attention') AS held",
        [connection.id],
      )
    ).rows[0].held;
  const heldBefore = await salesHeld();
  const booking = (
    await db.query(
      `INSERT INTO channel_bookings(connection_id,booking_id,revision_id,provider_created_at,reference,channel,state,payload)
    VALUES($1,$2,$3,$4,$5,$6,'needs_attention',$7) ON CONFLICT(connection_id,booking_id) DO UPDATE
    SET revision_id=$3,provider_created_at=$4,reference=$5,channel=$6,payload=$7,state='needs_attention',issue=NULL,updated_at=now() RETURNING *`,
      [
        connection.id,
        b.booking_id,
        b.revision_id,
        b.inserted_at,
        b.reference,
        b.channel,
        b,
      ],
    )
  ).rows[0];
  await db.query("SAVEPOINT apply_booking");
  try {
    validateBooking(b);
    const oldRooms = (
      await db.query(
        `SELECT r.* FROM reservations r JOIN channel_booking_rooms l ON l.reservation_id=r.id WHERE l.channel_booking_id=$1 AND l.active FOR UPDATE OF r`,
        [booking.id],
      )
    ).rows;
    if (oldRooms.some((r) => ["inhouse", "departed"].includes(r.status)))
      throw new Error("booking_inhouse_review");
    if (b.status !== "cancelled" && oldRooms.length) {
      const money = (
        await db.query(
          `SELECT 1 FROM folio_entries WHERE reservation_id=ANY($1::uuid[]) AND kind<>'room_charge' LIMIT 1`,
          [oldRooms.map((r) => r.id)],
        )
      ).rowCount;
      if (money) throw new Error("booking_folio_review");
    }
    // Keep immutable night/folio history. Revisions replace unoccupied, unpaid stays atomically.
    for (const old of oldRooms) {
      await db.query(
        "UPDATE reservations SET status='cancelled',updated_at=now() WHERE id=$1",
        [old.id],
      );
      if (b.status !== "cancelled") {
        const charge = (
          await db.query(
            "SELECT SUM(amount_tzs) AS amount FROM folio_entries WHERE reservation_id=$1 AND kind='room_charge'",
            [old.id],
          )
        ).rows[0].amount;
        if (Number(charge))
          await db.query(
            `INSERT INTO folio_entries(property_id,reservation_id,kind,amount_tzs,description,created_by_subject)
          VALUES($1,$2,'adjustment',$3,'Replaced by channel booking revision','channel-worker')`,
            [connection.property_id, old.id, -Number(charge)],
          );
      }
    }
    await db.query(
      "UPDATE channel_booking_rooms SET active=false WHERE channel_booking_id=$1",
      [booking.id],
    );
    if (b.status !== "cancelled")
      for (const room of b.rooms) {
        const mapping = (
          await db.query(
            `SELECT rm.room_type,rp.id FROM channel_room_mappings rm JOIN channel_rate_mappings pm ON pm.connection_id=rm.connection_id
        JOIN rate_plans rp ON rp.id=pm.rate_plan_id AND rp.room_type=rm.room_type
        WHERE rm.connection_id=$1 AND rm.external_room_type_id=$2 AND pm.external_rate_plan_id=$3`,
            [connection.id, room.room_type_id, room.rate_plan_id],
          )
        ).rows[0];
        if (!mapping) throw new Error("booking_mapping_required");
        const available = (
          await db.query(
            `SELECT r.id FROM rooms r WHERE r.property_id=$1 AND r.room_type=$2 AND r.blocked_reason IS NULL
        AND NOT EXISTS(SELECT 1 FROM maintenance_tickets m WHERE m.room_id=r.id AND m.status<>'resolved')
        AND NOT EXISTS(SELECT 1 FROM reservations s WHERE s.room_id=r.id AND s.status<>'cancelled' AND s.arrival<$4 AND s.departure>$3)
        ORDER BY r.number LIMIT 1 FOR UPDATE OF r`,
            [
              connection.property_id,
              mapping.room_type,
              room.arrival,
              room.departure,
            ],
          )
        ).rows[0];
        if (!available) throw new Error("booking_room_conflict");
        const dates = calendarDays(room.arrival, room.departure),
          total = integerAmount(room.amount);
        const reservation = (
          await db.query(
            `INSERT INTO reservations(property_id,room_id,guest_name,guest_email,arrival,departure,adults,source,guest_locale,nightly_rate_tzs,request_key,rate_plan_id)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
            [
              connection.property_id,
              available.id,
              b.customer.name,
              b.customer.email,
              room.arrival,
              room.departure,
              room.adults,
              /booking/i.test(b.channel) ? "booking_com" : "other",
              b.customer.locale,
              Math.round(total / dates.length),
              randomUUID(),
              mapping.id,
            ],
          )
        ).rows[0];
        for (const d of dates)
          await db.query(
            "INSERT INTO reservation_nights(reservation_id,stay_date,rate_plan_id,rate_tzs) VALUES($1,$2,$3,$4)",
            [reservation.id, d, mapping.id, integerAmount(room.days[d])],
          );
        await db.query(
          `INSERT INTO folio_entries(property_id,reservation_id,kind,amount_tzs,description,created_by_subject)
        VALUES($1,$2,'room_charge',$3,$4,'channel-worker')`,
          [
            connection.property_id,
            reservation.id,
            total,
            `Channel booking ${b.reference}`,
          ],
        );
        await db.query(
          "INSERT INTO channel_booking_rooms(channel_booking_id,reservation_id,revision_id) VALUES($1,$2,$3)",
          [booking.id, reservation.id, b.revision_id],
        );
      }
    await db.query(
      `UPDATE channel_bookings SET state=$2,issue=$3 WHERE id=$1`,
      [
        booking.id,
        b.status === "cancelled" ? "cancelled" : "imported",
        b.status === "cancelled" && oldRooms.length
          ? "cancellation_folio_review"
          : null,
      ],
    );
    await db.query(
      `INSERT INTO audit_events(property_id,actor_subject,action,entity_type,entity_id,details)
      VALUES($1,'channel-worker','channel.booking_applied','channel_booking',$2,$3)`,
      [
        connection.property_id,
        booking.id,
        { revision_id: b.revision_id, status: b.status },
      ],
    );
    await db.query("RELEASE SAVEPOINT apply_booking");
  } catch (error) {
    await db.query("ROLLBACK TO SAVEPOINT apply_booking");
    if (!/^booking_/.test(error.message) && error.code !== "23P01") throw error;
    await db.query("UPDATE channel_bookings SET issue=$2 WHERE id=$1", [
      booking.id,
      error.code === "23P01" ? "booking_room_conflict" : error.message,
    ]);
  }
  // Reservation triggers already queue the affected nights. Only a change in the
  // property-wide review hold needs a full close/reopen of the selling horizon.
  if (heldBefore !== (await salesHeld())) {
    await db.query(
      `SELECT queue_channel_job($1,'availability',(now() AT TIME ZONE p.time_zone)::date,(now() AT TIME ZONE p.time_zone)::date+500),
       queue_channel_job($1,'restrictions',(now() AT TIME ZONE p.time_zone)::date,(now() AT TIME ZONE p.time_zone)::date+500)
       FROM properties p WHERE p.id=$2`,
      [connection.id, connection.property_id],
    );
  }
  return b;
}
