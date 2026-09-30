export type Locale = "en" | "sw";
export type Room = {
  id: string;
  property: string;
  number: string;
  type: string;
  rate: number;
  cleaning: "ready" | "dirty" | "inspect";
  blocked: boolean;
  issue?: string;
  repairDone?: boolean;
};
export type Stay = {
  id: string;
  property: string;
  name: string;
  email: string;
  room: string;
  arrival: string;
  departure: string;
  adults: number;
  status: "reserved" | "inhouse" | "departed" | "cancelled";
  source: "Direct" | "Booking.com" | "Walk-in";
  rate: number;
  paid: number;
  extras: number;
  language: Locale;
};
export const TODAY = "2026-09-29";
export const properties = [
  {
    id: "zanzibar",
    name: "Stone Town House",
    location: "Zanzibar",
    region: "Zanzibar",
  },
  {
    id: "mainland",
    name: "Arusha Garden Lodge",
    location: "Arusha",
    region: "Mainland",
  },
];
export const seedRooms: Room[] = [
  {
    id: "z101",
    property: "zanzibar",
    number: "101",
    type: "Garden double",
    rate: 210000,
    cleaning: "ready",
    blocked: false,
  },
  {
    id: "z102",
    property: "zanzibar",
    number: "102",
    type: "Garden double",
    rate: 210000,
    cleaning: "ready",
    blocked: false,
  },
  {
    id: "z103",
    property: "zanzibar",
    number: "103",
    type: "Courtyard king",
    rate: 260000,
    cleaning: "dirty",
    blocked: false,
  },
  {
    id: "z104",
    property: "zanzibar",
    number: "104",
    type: "Courtyard king",
    rate: 260000,
    cleaning: "ready",
    blocked: false,
  },
  {
    id: "z201",
    property: "zanzibar",
    number: "201",
    type: "Ocean suite",
    rate: 380000,
    cleaning: "ready",
    blocked: false,
  },
  {
    id: "z202",
    property: "zanzibar",
    number: "202",
    type: "Ocean suite",
    rate: 380000,
    cleaning: "inspect",
    blocked: true,
    issue: "AC leaking / Kiyoyozi kinavuja",
    repairDone: false,
  },
  {
    id: "z203",
    property: "zanzibar",
    number: "203",
    type: "Terrace double",
    rate: 290000,
    cleaning: "ready",
    blocked: false,
  },
  {
    id: "z204",
    property: "zanzibar",
    number: "204",
    type: "Terrace double",
    rate: 290000,
    cleaning: "ready",
    blocked: false,
  },
  ...["01", "02", "03", "04"].map((number, i): Room => ({
    id: `a${number}`,
    property: "mainland",
    number,
    type: "Garden cottage",
    rate: 240000,
    cleaning: i === 2 ? "dirty" : "ready",
    blocked: false,
  })),
];
export const seedStays: Stay[] = [
  {
    id: "K1042",
    property: "zanzibar",
    name: "Emma Wilson",
    email: "emma@example.com",
    room: "z101",
    arrival: TODAY,
    departure: "2026-10-02",
    adults: 2,
    status: "reserved",
    source: "Direct",
    rate: 210000,
    paid: 315000,
    extras: 0,
    language: "en",
  },
  {
    id: "K1043",
    property: "zanzibar",
    name: "Amina Juma",
    email: "amina@example.com",
    room: "z103",
    arrival: TODAY,
    departure: "2026-10-01",
    adults: 2,
    status: "reserved",
    source: "Walk-in",
    rate: 260000,
    paid: 0,
    extras: 0,
    language: "sw",
  },
  {
    id: "K1039",
    property: "zanzibar",
    name: "Luca Moretti",
    email: "luca@example.com",
    room: "z201",
    arrival: "2026-09-27",
    departure: "2026-10-01",
    adults: 2,
    status: "inhouse",
    source: "Booking.com",
    rate: 380000,
    paid: 1520000,
    extras: 0,
    language: "en",
  },
  {
    id: "K1038",
    property: "zanzibar",
    name: "Neema Mushi",
    email: "neema@example.com",
    room: "z102",
    arrival: "2026-09-28",
    departure: "2026-09-30",
    adults: 1,
    status: "inhouse",
    source: "Direct",
    rate: 210000,
    paid: 420000,
    extras: 0,
    language: "sw",
  },
  {
    id: "K1035",
    property: "zanzibar",
    name: "Daniel Kim",
    email: "daniel@example.com",
    room: "z104",
    arrival: "2026-09-26",
    departure: TODAY,
    adults: 2,
    status: "inhouse",
    source: "Direct",
    rate: 260000,
    paid: 780000,
    extras: 0,
    language: "en",
  },
  {
    id: "K2001",
    property: "mainland",
    name: "James Okello",
    email: "james@example.com",
    room: "a01",
    arrival: TODAY,
    departure: "2026-10-03",
    adults: 2,
    status: "reserved",
    source: "Direct",
    rate: 240000,
    paid: 480000,
    extras: 0,
    language: "en",
  },
  {
    id: "K2002",
    property: "mainland",
    name: "Sara Ahmed",
    email: "sara@example.com",
    room: "a02",
    arrival: "2026-09-28",
    departure: "2026-10-02",
    adults: 2,
    status: "inhouse",
    source: "Direct",
    rate: 240000,
    paid: 960000,
    extras: 0,
    language: "en",
  },
];
export function nights(a: string, b: string) {
  return Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86400000));
}
export function validDate(v: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v
  );
}
export function total(s: Omit<Stay, "id">) {
  return nights(s.arrival, s.departure) * s.rate + s.extras;
}
export function balance(s: Stay) {
  return Math.max(0, total(s) - s.paid);
}
export function available(
  room: Room,
  arrival: string,
  departure: string,
  stays: Stay[],
  exclude?: string,
) {
  return (
    validDate(arrival) &&
    validDate(departure) &&
    arrival < departure &&
    !room.blocked &&
    !stays.some(
      (s) =>
        s.id !== exclude &&
        s.room === room.id &&
        !["cancelled", "departed"].includes(s.status) &&
        s.arrival < departure &&
        s.departure > arrival,
    )
  );
}
export function validateStay(
  s: Omit<Stay, "id">,
  rooms: Room[],
  stays: Stay[],
) {
  if (s.name.trim().length < 2) return "name";
  if (s.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email)) return "email";
  if (!Number.isInteger(s.adults) || s.adults < 1 || s.adults > 20)
    return "guests";
  if (!Number.isSafeInteger(s.rate) || s.rate <= 0)
    return "rate";
  if (!Number.isSafeInteger(s.paid) || s.paid < 0)
    return "payment";
  if (!Number.isSafeInteger(s.extras) || s.extras < 0)
    return "extras";
  if (
    !validDate(s.arrival) ||
    !validDate(s.departure) ||
    nights(s.arrival, s.departure) < 1
  )
    return "dates";
  const r = rooms.find((r) => r.id === s.room && r.property === s.property);
  if (!r || !available(r, s.arrival, s.departure, stays)) return "availability";
  if (s.paid > total(s)) return "payment";
  return null;
}
export function validCharge(amount: number) {
  return Number.isSafeInteger(amount) && amount > 0;
}
export function checkInError(s: Stay, r: Room, stays: Stay[] = []) {
  if (s.status !== "reserved") return "status";
  if (r.id !== s.room || r.property !== s.property) return "room";
  if (
    stays.some(
      (other) =>
        other.id !== s.id &&
        other.room === s.room &&
        other.status === "inhouse",
    )
  )
    return "occupied";
  if (r.blocked || r.cleaning !== "ready") return "room";
  if (s.arrival > TODAY || s.departure <= TODAY) return "arrival";
  return null;
}
export function money(v: number, locale: Locale = "en", compact = false) {
  return new Intl.NumberFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
    maximumFractionDigits: 0,
    ...(compact ? { notation: "compact" as const } : {}),
  }).format(v);
}
