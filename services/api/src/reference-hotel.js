import { randomUUID } from "node:crypto";

// Explicitly invoked, property-scoped fictional data. Never runs during migrations.
export async function seedReferenceHotel(db, propertyId, subject) {
  const property = (
    await db.query("SELECT * FROM properties WHERE id=$1 FOR UPDATE", [
      propertyId,
    ])
  ).rows[0];
  if (property.reference_seeded_at)
    return { seeded: false, already_configured: true };
  if (property.name !== "The Quiet Stay")
    throw new Error("Reference setup is only for The Quiet Stay");
  if (
    (
      await db.query(
        "SELECT 1 FROM reservations WHERE property_id=$1 LIMIT 1",
        [propertyId],
      )
    ).rowCount
  )
    throw new Error(
      "Reference setup requires a property without existing reservations",
    );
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
  const roomIds = {};
  const types = ["Standard Double", "Garden Twin", "Courtyard Suite"];
  const rates = [250000, 280000, 390000];
  await db.query(
    "UPDATE rooms SET number='101',room_type=$2,nightly_rate_tzs=$3,blocked_reason=NULL WHERE property_id=$1 AND number='PROVISIONAL-01'",
    [propertyId, types[0], rates[0]],
  );
  for (let i = 0; i < 16; i++) {
    const number = String(i < 8 ? 101 + i : 201 + i - 8);
    const type = i < 8 ? 0 : i < 12 ? 1 : 2;
    const status = ["107", "207"].includes(number)
      ? "dirty"
      : number === "205"
        ? "inspect"
        : "ready";
    const room = (
      await db.query(
        `INSERT INTO rooms(property_id,number,room_type,nightly_rate_tzs,housekeeping_status)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT(property_id,number) DO UPDATE SET room_type=EXCLUDED.room_type,
      nightly_rate_tzs=EXCLUDED.nightly_rate_tzs,housekeeping_status=EXCLUDED.housekeeping_status RETURNING id`,
        [propertyId, number, types[type], rates[type], status],
      )
    ).rows[0];
    roomIds[number] = { id: room.id, rate: rates[type], type: types[type] };
  }
  const planIds = {};
  for (let i = 0; i < 3; i++) {
    planIds[types[i]] = (
      await db.query(
        `INSERT INTO rate_plans(property_id,name,room_type,nightly_rate_tzs,public_visible)
      VALUES($1,$2,$3,$4,true) RETURNING id`,
        [propertyId, `${types[i]} · flexible`, types[i], rates[i]],
      )
    ).rows[0].id;
  }
  await db.query(
    "UPDATE rate_plans SET active=false,public_visible=false WHERE property_id=$1 AND name='Market benchmark — provisional'",
    [propertyId],
  );
  const team = [];
  for (const [name, role, specialty, capacity] of [
    ["Asha Salim", "Front desk", "Guest arrivals", 8],
    ["Neema Juma", "Housekeeping", "Room preparation", 6],
    ["Baraka Ali", "Maintenance", "Plumbing & electrical", 4],
    ["Omar Said", "Guest services", "Transfers & experiences", 5],
  ]) {
    team.push(
      (
        await db.query(
          "INSERT INTO property_team(property_id,name,role,specialty,capacity,email) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
          [
            propertyId,
            name,
            role,
            specialty,
            capacity,
            `${name.split(" ")[0].toLowerCase()}@thequietstay.example`,
          ],
        )
      ).rows[0].id,
    );
  }
  const names = [
    "Lina Moyo",
    "Daniel Kato",
    "Amara Amani",
    "Noah Mwanga",
    "Sofia Bahari",
    "Elias Nuru",
    "Zuri Said",
    "Adam Baraka",
    "Maya Juma",
    "Leo Salim",
    "Sara Mushi",
    "Isaac Tamu",
  ];
  let serial = 0;
  const reservations = [];
  async function stay(number, arrival, departure, status, index, paid = 1) {
    const room = roomIds[number],
      name = names[index % names.length],
      nights = departure - arrival;
    const rid = randomUUID(),
      method = ["mobile_money", "bank_transfer", "card_external"][index % 3];
    const source = ["direct", "booking_com", "direct", "walk_in"][index % 4];
    const reference = `REF-QS-${String(++serial).padStart(4, "0")}`;
    const createdAt = `${day(Math.min(arrival - 2, 0))}T08:00:00+03:00`;
    await db.query(
      `INSERT INTO reservations(id,property_id,room_id,guest_name,guest_email,arrival,departure,adults,source,nightly_rate_tzs,request_key,status,rate_plan_id,created_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,2,$8,$9,$10,$11,$12,$13)`,
      [
        rid,
        propertyId,
        room.id,
        name,
        `${name.split(" ")[0].toLowerCase()}${serial}@guest.example`,
        day(arrival),
        day(departure),
        source,
        room.rate,
        randomUUID(),
        status,
        planIds[room.type],
        createdAt,
      ],
    );
    for (let d = arrival; d < departure; d++)
      await db.query(
        "INSERT INTO reservation_nights(reservation_id,stay_date,rate_plan_id,rate_tzs) VALUES($1,$2,$3,$4)",
        [rid, day(d), planIds[room.type], room.rate],
      );
    await db.query(
      `INSERT INTO folio_entries(property_id,reservation_id,kind,amount_tzs,description,created_by_subject,created_at)
      VALUES($1,$2,'room_charge',$3,'Reference stay · accommodation',$4,$5)`,
      [propertyId, rid, nights * room.rate, subject, createdAt],
    );
    let paymentId = null;
    if (paid)
      paymentId = (
        await db.query(
          `INSERT INTO folio_entries(property_id,reservation_id,kind,amount_tzs,description,payment_method,external_reference,created_by_subject,created_at)
      VALUES($1,$2,'payment',$3,'Reference payment · no money transferred',$4,$5,$6,$7) RETURNING id`,
          [
            propertyId,
            rid,
            -Math.round(nights * room.rate * paid),
            method,
            reference,
            subject,
            `${day(Math.min(arrival, 0))}T09:00:00+03:00`,
          ],
        )
      ).rows[0].id;
    if (source === "booking_com")
      await db.query(
        "INSERT INTO ota_imports(property_id,source,external_id,reservation_id) VALUES($1,'booking_com',$2,$3)",
        [propertyId, reference, rid],
      );
    const result = {
      id: rid,
      paymentId,
      method,
      reference,
      total: nights * room.rate,
      room,
    };
    reservations.push(result);
    return result;
  }
  for (let d = -28; d <= -5; d++)
    for (let r = 0; r < 3 + (Math.abs(d) % 3); r++)
      await stay(String(101 + r), d, d + 1, "departed", r - d);
  await stay("101", -3, 2, "inhouse", 0, 1);
  await stay("102", -2, 0, "inhouse", 1, 1);
  await stay("103", -2, 0, "inhouse", 2, 0.5);
  await stay("104", -2, 1, "inhouse", 3, 1);
  await stay("105", -1, 3, "inhouse", 4, 0.5);
  await stay("106", -1, 1, "inhouse", 5, 1);
  await stay("107", 0, 3, "reserved", 6, 0.5);
  await stay("108", 0, 2, "reserved", 7, 1);
  await stay("201", 0, 4, "reserved", 8, 0.5);
  await stay("202", 1, 4, "reserved", 9, 0);
  await stay("206", 2, 5, "reserved", 10, 0.5);
  await stay("208", 3, 6, "reserved", 11, 0);
  // Stored sample commercial documents exercise the same immutable document viewer.
  for (const item of reservations.slice(-12, -10)) {
    const r = (
      await db.query(
        "SELECT id,guest_name,arrival,departure,status FROM reservations WHERE id=$1",
        [item.id],
      )
    ).rows[0];
    const entries = (
      await db.query(
        "SELECT id,kind,amount_tzs,description,payment_method,external_reference,created_at FROM folio_entries WHERE reservation_id=$1 ORDER BY created_at,id",
        [item.id],
      )
    ).rows;
    await db.query(
      "INSERT INTO commercial_documents(property_id,reservation_id,kind,locale,snapshot,created_by_subject) VALUES($1,$2,'statement','en',$3,$4)",
      [
        propertyId,
        item.id,
        JSON.stringify({
          property_name: property.name,
          jurisdiction: "zanzibar",
          reservation: r,
          entries,
          balance_tzs: entries.reduce(
            (sum, e) => sum + Number(e.amount_tzs),
            0,
          ),
          notice:
            "Fictional reference statement. Commercial record only; not a tax invoice or fiscal receipt.",
        }),
        subject,
      ],
    );
  }
  const refundStay = reservations[0];
  const refund = (
    await db.query(
      `INSERT INTO folio_entries(property_id,reservation_id,kind,amount_tzs,description,payment_method,external_reference,created_by_subject)
    VALUES($1,$2,'refund',50000,'Reference refund · service recovery',$3,'REF-RF-001',$4) RETURNING id`,
      [propertyId, refundStay.id, refundStay.method, subject],
    )
  ).rows[0].id;
  await db.query(
    "INSERT INTO refund_records(property_id,payment_entry_id,refund_entry_id,reason) VALUES($1,$2,$3,'Reference service recovery')",
    [propertyId, refundStay.paymentId, refund],
  );
  await db.query(
    "INSERT INTO folio_entries(property_id,reservation_id,kind,amount_tzs,description,created_by_subject) VALUES($1,$2,'adjustment',-50000,'Reference service recovery credit',$3)",
    [propertyId, refundStay.id, subject],
  );
  for (const [number, title, priority, status, estimate, extra, note] of [
    [
      "203",
      "Water leak under the basin",
      "urgent",
      "open",
      85000,
      0,
      "A slow leak was found during room inspection. Isolate the supply and replace the flexible connector before releasing the room.",
    ],
    [
      "204",
      "Air conditioner not cooling",
      "normal",
      "in_progress",
      120000,
      45000,
      "The fan runs but the room remains warm. A replacement capacitor is needed after the initial diagnostic.",
    ],
    [
      "208",
      "Balcony latch adjusted",
      "low",
      "resolved",
      25000,
      0,
      "Latch alignment corrected. Housekeeping completed the final room inspection.",
    ],
  ]) {
    const ticket = (
      await db.query(
        `INSERT INTO maintenance_tickets(property_id,room_id,title,notes,priority,status,assigned_to,due_at,estimate_tzs,approved_tzs,requested_extra_tzs,extra_reason,checklist,resolved_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,now()+interval '3 hours',$8,$9,$10,$11,$12,CASE WHEN $6='resolved' THEN now() ELSE NULL END) RETURNING id`,
        [
          propertyId,
          roomIds[number].id,
          title,
          note,
          priority,
          status,
          status === "open" ? null : team[2],
          estimate,
          status === "open" ? 0 : estimate,
          extra,
          extra ? "Replacement capacitor after diagnostic" : "",
          JSON.stringify([
            { label: "Inspect and diagnose", done: status !== "open" },
            { label: "Complete repair", done: status === "resolved" },
            {
              label: "Test and hand back to housekeeping",
              done: status === "resolved",
            },
          ]),
        ],
      )
    ).rows[0];
    await db.query(
      "INSERT INTO maintenance_events(ticket_id,action,note,actor_subject) VALUES($1,'opened','Reference work order created',$2)",
      [ticket.id, subject],
    );
    if (status !== "open")
      await db.query(
        "INSERT INTO maintenance_events(ticket_id,action,note,actor_subject) VALUES($1,'assigned','Assigned to Baraka Ali',$2)",
        [ticket.id, subject],
      );
  }
  const batch = (
    await db.query(
      "INSERT INTO reconciliation_batches(property_id,provider,request_key,created_by_subject) VALUES($1,'Reference mobile-money settlement',$2,$3) RETURNING id",
      [propertyId, randomUUID(), subject],
    )
  ).rows[0].id;
  for (const item of reservations
    .filter((r) => r.method === "mobile_money")
    .slice(1, 4))
    await db.query(
      "INSERT INTO reconciliation_lines(batch_id,external_reference,payment_method,amount_tzs,matched_entry_id,result) VALUES($1,$2,'mobile_money',$3,$4,'matched')",
      [batch, item.reference, item.total, item.paymentId],
    );
  await db.query(
    "INSERT INTO reconciliation_lines(batch_id,external_reference,payment_method,amount_tzs,result) VALUES($1,'REF-UNMATCHED-001','mobile_money',125000,'unmatched')",
    [batch],
  );
  for (let i = 0; i < 3; i++)
    await db.query(
      `INSERT INTO booking_inquiries(property_id,room_id,rate_plan_id,arrival,departure,adults,quoted_total_tzs,guest_name,guest_email,guest_locale,request_key)
    VALUES($1,$2,$3,$4,$5,2,$6,$7,$8,$9,$10)`,
      [
        propertyId,
        roomIds["206"].id,
        planIds[types[2]],
        day(7 + i * 3),
        day(9 + i * 3),
        rates[2] * 2,
        names[9 + i],
        `request${i + 1}@guest.example`,
        i === 1 ? "sw" : "en",
        randomUUID(),
      ],
    );
  await db.query(
    `INSERT INTO public_sites(property_id,slug,tagline_en,tagline_sw,description_en,description_sw,contact_email,published,booking_enabled)
    VALUES($1,'the-quiet-stay','A little space to slow down.','Nafasi ya kupumzika kwa utulivu.',$2,$3,'bookings@thequietstay.example',true,true)
    ON CONFLICT(property_id) DO UPDATE SET slug=EXCLUDED.slug,tagline_en=EXCLUDED.tagline_en,tagline_sw=EXCLUDED.tagline_sw,description_en=EXCLUDED.description_en,description_sw=EXCLUDED.description_sw,contact_email=EXCLUDED.contact_email,published=true,booking_enabled=true`,
    [
      propertyId,
      "The Quiet Stay is a fictional 16-room Zanzibar hotel built to explore Karibu. Review courtyard suites, garden twins and calm double rooms, then practice the complete booking journey. No real accommodation or payment is offered.",
      "The Quiet Stay ni hoteli ya kubuni yenye vyumba 16 Zanzibar kwa ajili ya kujaribu Karibu. Angalia vyumba na ujaribu hatua zote za kuomba nafasi. Hakuna malazi halisi wala malipo yanayotolewa.",
    ],
  );
  await db.query(
    `UPDATE properties SET is_reference=true,reference_seeded_at=now(),profile=$2 WHERE id=$1`,
    [
      propertyId,
      JSON.stringify({
        location: "Stone Town, Zanzibar",
        address: "Fictional property · Zanzibar, Tanzania",
        booking_email: "bookings@thequietstay.example",
        check_in: "14:00",
        check_out: "11:00",
        currency: "TZS",
        amenities: ["Breakfast", "Courtyard", "Wi-Fi", "Airport transfers"],
        policies: {
          en: "Reference rates only. No real accommodation is offered. Practice cancellations are free up to 48 hours before arrival.",
          sw: "Bei za majaribio tu. Hakuna malazi halisi. Ghairi nafasi ya majaribio bila gharama hadi saa 48 kabla ya kuwasili.",
        },
        seed_date: day(0),
      }),
    ],
  );
  await db.query(
    "INSERT INTO audit_events(property_id,actor_subject,action,entity_type,entity_id,details) VALUES($1,$2,'reference.configured','property',$1,$3)",
    [propertyId, subject, JSON.stringify({ rooms: 16, fictional: true })],
  );
  return { seeded: true, rooms: 16, reservations: reservations.length };
}
