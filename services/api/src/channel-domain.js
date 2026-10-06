export const channelNames = {
  booking_com: "Booking.com",
  airbnb: "Airbnb",
  expedia: "Expedia",
  agoda: "Agoda",
  other: "Other channel",
};
const iso = (date) => new Date(date).toISOString().slice(0, 10);
export function calendarDays(from, to) {
  if (
    ![from, to].every(
      (d) =>
        typeof d === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(d) &&
        !Number.isNaN(Date.parse(d)) &&
        iso(d) === d,
    )
  )
    throw new Error("invalid_dates");
  const count = (Date.parse(to) - Date.parse(from)) / 86400000;
  if (!Number.isInteger(count) || count < 1 || count > 366)
    throw new Error("invalid_range");
  return Array.from({ length: count }, (_, i) =>
    iso(Date.parse(from) + i * 86400000),
  );
}

// One inventory pool, counted by stay date. Departure frees the night for a new arrival.
export function inventoryGrid(rooms, stays, from, to) {
  const types = [...new Set(rooms.map((r) => r.room_type))].sort();
  return calendarDays(from, to).flatMap((date) =>
    types.map((room_type) => {
      const typeRooms = rooms.filter((r) => r.room_type === room_type);
      let available = 0,
        occupied = 0,
        blocked = 0;
      for (const room of typeRooms) {
        const busy = stays.some(
          (s) =>
            s.room_id === room.id &&
            s.status !== "cancelled" &&
            s.arrival <= date &&
            s.departure > date,
        );
        if (busy) occupied++;
        else if (room.blocked_reason || room.maintenance_open) blocked++;
        else available++;
      }
      return {
        date,
        room_type,
        total: typeRooms.length,
        available,
        occupied,
        blocked,
      };
    }),
  );
}

export function checkSellingRules(rules, arrival, departure) {
  const nights = calendarDays(arrival, departure).length;
  for (const rule of rules) {
    if (
      rule.stay_date >= arrival &&
      rule.stay_date < departure &&
      rule.stop_sell
    )
      return "stop_sell";
    if (rule.stay_date === arrival) {
      if (rule.closed_to_arrival) return "closed_to_arrival";
      if (nights < rule.min_stay) return "minimum_stay";
      if (nights > rule.max_stay) return "maximum_stay";
    }
    if (rule.stay_date === departure && rule.closed_to_departure)
      return "closed_to_departure";
  }
  return null;
}

export function readiness({
  connection,
  rooms,
  plans,
  roomMappings,
  rateMappings,
  credentialReady,
}) {
  const types = [...new Set(rooms.map((r) => r.room_type))];
  const active = plans.filter((p) => p.active);
  return [
    { key: "inventory", ready: types.length > 0, count: rooms.length },
    { key: "rates", ready: active.length > 0, count: active.length },
    { key: "credentials", ready: credentialReady },
    {
      key: "provider",
      ready: !!connection?.verified_at && connection.status === "verified",
    },
    {
      key: "rooms",
      ready:
        types.length > 0 &&
        types.every((t) => roomMappings.some((m) => m.room_type === t)),
      count: roomMappings.length,
    },
    {
      key: "plans",
      ready:
        active.length > 0 &&
        active.every((p) => rateMappings.some((m) => m.rate_plan_id === p.id)),
      count: rateMappings.length,
    },
    // A read-access check is never evidence of a certified two-way connection.
    { key: "certification", ready: false },
  ];
}
