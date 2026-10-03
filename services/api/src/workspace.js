import { seedReferenceHotel } from "./reference-hotel.js";

export function createWorkspace({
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
}) {
  return async function handle(req, res, url, parts, propertyId, subject) {
    const resource = parts[3];
    if (
      resource === "reference" &&
      parts[4] === "setup" &&
      parts.length === 5 &&
      req.method === "POST"
    ) {
      if (process.env.REFERENCE_PROPERTY_ID !== propertyId)
        throw new ApiError(403, "reference_setup_disabled");
      const result = await tx(async (db) => {
        const property = await access(db, propertyId, subject, "manage");
        if (property.role !== "owner") throw new ApiError(403, "forbidden");
        return seedReferenceHotel(db, propertyId, subject);
      });
      return send(res, 200, result);
    }
    if (
      resource === "workspace" &&
      parts.length === 4 &&
      req.method === "GET"
    ) {
      const property = await access(pool, propertyId, subject, "read");
      const canFinance = ["owner", "manager", "finance"].includes(
        property.role,
      );
      const canGuests = ["owner", "manager", "front_desk", "finance"].includes(
        property.role,
      );
      const span = Number(url.searchParams.get("days") || 14);
      assert([7, 14, 28].includes(span));
      const day = (
        await pool.query("SELECT (now() AT TIME ZONE $1)::date::text AS day", [
          property.time_zone,
        ])
      ).rows[0].day;
      const [
        profile,
        roomStats,
        daily,
        tickets,
        team,
        activity,
        inquiries,
        cash,
        sources,
      ] = await Promise.all([
        pool.query(
          "SELECT is_reference,profile,reference_seeded_at FROM properties WHERE id=$1",
          [propertyId],
        ),
        pool.query(
          `SELECT r.id,r.number,r.room_type,r.housekeeping_status,r.blocked_reason,
          EXISTS(SELECT 1 FROM reservations s WHERE s.room_id=r.id AND s.status='inhouse') AS occupied,
          EXISTS(SELECT 1 FROM maintenance_tickets m WHERE m.room_id=r.id AND m.status<>'resolved') AS maintenance_open
          FROM rooms r WHERE r.property_id=$1 ORDER BY r.number`,
          [propertyId],
        ),
        pool.query(
          `SELECT d::date::text AS day,COUNT(n.reservation_id)::integer AS sold,
          COALESCE(SUM(n.rate_tzs),0)::text AS revenue_tzs
          FROM generate_series($2::date-($3::integer-1),$2::date,interval '1 day') d
          LEFT JOIN (reservation_nights n JOIN reservations s ON s.id=n.reservation_id AND s.property_id=$1 AND s.status<>'cancelled')
          ON n.stay_date=d::date GROUP BY d ORDER BY d`,
          [propertyId, day, span],
        ),
        pool.query(
          `SELECT m.*,r.number AS room_number,t.name AS assignee_name FROM maintenance_tickets m
          JOIN rooms r ON r.id=m.room_id LEFT JOIN property_team t ON t.id=m.assigned_to
          WHERE m.property_id=$1 ORDER BY (m.status='resolved'),(m.priority='urgent') DESC,m.opened_at DESC LIMIT 30`,
          [propertyId],
        ),
        pool.query(
          `SELECT t.id,t.name,t.role,t.specialty,t.capacity,(t.identity_subject IS NOT NULL) AS has_login,COUNT(m.id) FILTER(WHERE m.status<>'resolved')::integer AS open_jobs
          FROM property_team t LEFT JOIN maintenance_tickets m ON m.assigned_to=t.id
          WHERE t.property_id=$1 GROUP BY t.id ORDER BY t.name`,
          [propertyId],
        ),
        pool.query(
          "SELECT id,action,entity_type,created_at FROM audit_events WHERE property_id=$1 ORDER BY created_at DESC LIMIT 6",
          [propertyId],
        ),
        canGuests
          ? pool.query(
              "SELECT COUNT(*)::integer AS count FROM booking_inquiries WHERE property_id=$1 AND status='new'",
              [propertyId],
            )
          : Promise.resolve({ rows: [{ count: 0 }] }),
        canFinance
          ? pool.query(
              `SELECT COALESCE(-SUM(amount_tzs) FILTER(WHERE kind='payment'),0)::text AS collected_tzs,
          COALESCE(SUM(amount_tzs) FILTER(WHERE kind='refund'),0)::text AS refunded_tzs
          FROM folio_entries WHERE property_id=$1 AND created_at >= $2::date-($3::integer-1) AND created_at < $2::date+1`,
              [propertyId, day, span],
            )
          : Promise.resolve({ rows: [{}] }),
        canGuests
          ? pool.query(
              "SELECT source,COUNT(*)::integer AS count FROM reservations WHERE property_id=$1 AND status<>'cancelled' AND arrival >= $2::date-($3::integer-1) GROUP BY source ORDER BY count DESC",
              [propertyId, day, span],
            )
          : Promise.resolve({ rows: [] }),
      ]);
      return send(res, 200, {
        workspace: {
          day,
          days: span,
          ...profile.rows[0],
          rooms: roomStats.rows,
          daily: daily.rows.map((row) => ({
            ...row,
            revenue_tzs: canFinance ? row.revenue_tzs : null,
          })),
          tickets: tickets.rows,
          team: team.rows,
          activity: activity.rows,
          inquiry_count: inquiries.rows[0].count,
          cash: canFinance ? cash.rows[0] : null,
          sources: sources.rows,
        },
      });
    }
    if (resource === "work-orders" && parts.length === 5) {
      const ticketId = id(parts[4]);
      if (req.method === "GET") {
        const property = await access(pool, propertyId, subject, "read");
        const ticket = (
          await pool.query(
            `SELECT m.*,r.number AS room_number,r.room_type,t.name AS assignee_name,t.identity_subject AS assigned_subject
          FROM maintenance_tickets m JOIN rooms r ON r.id=m.room_id LEFT JOIN property_team t ON t.id=m.assigned_to
          WHERE m.id=$1 AND m.property_id=$2`,
            [ticketId, propertyId],
          )
        ).rows[0];
        if (!ticket) throw new ApiError(404, "maintenance_not_found");
        const canUpdate =
          ["owner", "manager"].includes(property.role) ||
          ticket.assigned_subject === subject;
        if (property.role === "maintenance" && !canUpdate)
          throw new ApiError(404, "maintenance_not_found");
        delete ticket.assigned_subject;
        const events = await pool.query(
          "SELECT id,action,note,created_at FROM maintenance_events WHERE ticket_id=$1 ORDER BY created_at",
          [ticketId],
        );
        return send(res, 200, {
          ticket,
          events: events.rows,
          can_update: canUpdate,
        });
      }
      if (req.method === "PATCH") {
        const body = await json(req);
        const action = text(body.action, 2, 30);
        assert(
          [
            "assign",
            "checklist",
            "request_extra",
            "approve_extra",
            "decline_extra",
            "resolve",
            "note",
          ].includes(action),
        );
        const ticket = await tx(async (db) => {
          const property = await access(db, propertyId, subject, "read");
          const prior = (
            await db.query(
              "SELECT * FROM maintenance_tickets WHERE id=$1 AND property_id=$2 FOR UPDATE",
              [ticketId, propertyId],
            )
          ).rows[0];
          if (!prior) throw new ApiError(404, "maintenance_not_found");
          if (!["owner", "manager"].includes(property.role)) {
            if (["assign", "approve_extra", "decline_extra"].includes(action))
              throw new ApiError(403, "forbidden");
            const own = await db.query(
              "SELECT 1 FROM property_team WHERE id=$1 AND property_id=$2 AND identity_subject=$3",
              [prior.assigned_to, propertyId, subject],
            );
            if (!own.rowCount) throw new ApiError(403, "forbidden");
          }
          if (prior.status === "resolved" && action !== "note")
            throw new ApiError(409, "invalid_status");
          let note = "";
          if (action === "assign") {
            const assignee = id(body.assigned_to);
            const estimate = amount(body.estimate_tzs);
            assert(
              typeof body.due_at === "string" &&
                Number.isFinite(Date.parse(body.due_at)),
              "invalid_date",
            );
            const person = (
              await db.query(
                "SELECT name FROM property_team WHERE id=$1 AND property_id=$2",
                [assignee, propertyId],
              )
            ).rows[0];
            if (!person) throw new ApiError(404, "assignee_not_found");
            if (prior.status !== "open")
              throw new ApiError(409, "invalid_status");
            await db.query(
              "UPDATE maintenance_tickets SET assigned_to=$3,due_at=$4,estimate_tzs=$5,approved_tzs=$5,status='in_progress' WHERE id=$1 AND property_id=$2",
              [ticketId, propertyId, assignee, body.due_at, estimate],
            );
            note = `Assigned to ${person.name}. Budget TZS ${estimate.toLocaleString("en-TZ")}.`;
          } else if (action === "checklist") {
            assert(
              Array.isArray(body.checklist) &&
                body.checklist.length > 0 &&
                body.checklist.length <= 20,
            );
            const list = body.checklist.map((item) => {
              assert(typeof item.done === "boolean");
              return { label: text(item.label, 2, 120), done: item.done };
            });
            await db.query(
              "UPDATE maintenance_tickets SET checklist=$2 WHERE id=$1",
              [ticketId, JSON.stringify(list)],
            );
            note = "Work checklist updated";
          } else if (action === "request_extra") {
            if (
              prior.status !== "in_progress" ||
              Number(prior.requested_extra_tzs) > 0
            )
              throw new ApiError(409, "invalid_status");
            const extra = amount(body.amount_tzs);
            note = text(body.reason, 3, 500);
            await db.query(
              "UPDATE maintenance_tickets SET requested_extra_tzs=$2,extra_reason=$3 WHERE id=$1",
              [ticketId, extra, note],
            );
          } else if (action === "approve_extra" || action === "decline_extra") {
            if (Number(prior.requested_extra_tzs) <= 0)
              throw new ApiError(409, "no_pending_approval");
            if (action === "approve_extra")
              await db.query(
                "UPDATE maintenance_tickets SET approved_tzs=approved_tzs+requested_extra_tzs,requested_extra_tzs=0 WHERE id=$1",
                [ticketId],
              );
            else
              await db.query(
                "UPDATE maintenance_tickets SET requested_extra_tzs=0 WHERE id=$1",
                [ticketId],
              );
            note = `${action === "approve_extra" ? "Approved" : "Declined"} TZS ${Number(prior.requested_extra_tzs).toLocaleString("en-TZ")} extra. ${prior.extra_reason}`;
          } else if (action === "resolve") {
            if (
              Number(prior.requested_extra_tzs) > 0 ||
              !prior.checklist.length ||
              prior.checklist.some((item) => !item.done)
            )
              throw new ApiError(409, "work_incomplete");
            await db.query(
              "UPDATE maintenance_tickets SET status='resolved',resolved_at=now() WHERE id=$1",
              [ticketId],
            );
            await db.query(
              "UPDATE rooms SET housekeeping_status='inspect' WHERE id=$1 AND property_id=$2",
              [prior.room_id, propertyId],
            );
            note =
              "Repair complete. Room returned for housekeeping inspection.";
          } else {
            note = text(body.note, 3, 1000);
          }
          await db.query(
            "INSERT INTO maintenance_events(ticket_id,action,note,actor_subject) VALUES($1,$2,$3,$4)",
            [ticketId, action, note, subject],
          );
          await audit(
            db,
            propertyId,
            subject,
            `maintenance.${action}`,
            "maintenance_ticket",
            ticketId,
          );
          return (
            await db.query("SELECT * FROM maintenance_tickets WHERE id=$1", [
              ticketId,
            ])
          ).rows[0];
        });
        return send(res, 200, { ticket });
      }
    }
    return false;
  };
}
