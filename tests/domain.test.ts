import { test } from "node:test";
import assert from "node:assert/strict";
import {
  seedRooms,
  seedStays,
  available,
  validateStay,
  checkInError,
  nights,
  balance,
  total,
  validDate,
  validCharge,
} from "../src/lib/domain.ts";
test("an overlapping reservation cannot take an occupied interval", () => {
  assert.equal(
    available(seedRooms[0], "2026-09-30", "2026-10-01", seedStays),
    false,
  );
});
test("back-to-back stays are permitted on the checkout date", () => {
  assert.equal(
    available(seedRooms[0], "2026-10-02", "2026-10-04", seedStays),
    true,
  );
});
test("a maintenance block prevents new bookings", () => {
  assert.equal(available(seedRooms[5], "2026-11-01", "2026-11-02", []), false);
});
test("dirty rooms cannot be checked in", () => {
  assert.equal(checkInError(seedStays[1], seedRooms[2]), "room");
});
test("a ready arrival can be checked in", () => {
  assert.equal(checkInError(seedStays[0], seedRooms[0]), null);
});
test("invalid dates and zero-night stays are rejected", () => {
  assert.equal(validDate("2026-02-30"), false);
  assert.equal(
    validateStay(
      { ...seedStays[0], arrival: "2026-09-29", departure: "2026-09-29" },
      seedRooms,
      [],
    ),
    "dates",
  );
});
test("property and room must belong together", () => {
  assert.equal(
    validateStay({ ...seedStays[0], property: "mainland" }, seedRooms, []),
    "availability",
  );
});
test("folio totals include extras and deposits exactly once", () => {
  const s = { ...seedStays[0], extras: 65000 };
  assert.equal(nights(s.arrival, s.departure), 3);
  assert.equal(total(s), 695000);
  assert.equal(balance(s), 380000);
});

test("same-day turnover requires the previous guest to actually check out", () => {
  const room = seedRooms.find((r) => r.id === "z104")!;
  const arrival = { ...seedStays[0], id: "new", room: room.id };
  assert.equal(
    available(room, arrival.arrival, arrival.departure, seedStays),
    true,
  );
  assert.equal(checkInError(arrival, room, seedStays), "occupied");
  const departed = seedStays.map((s) =>
    s.room === room.id ? { ...s, status: "departed" as const } : s,
  );
  assert.equal(
    checkInError(arrival, { ...room, cleaning: "dirty" }, departed),
    "room",
  );
  assert.equal(checkInError(arrival, room, departed), null);
});

test("invalid availability intervals never advertise rooms", () => {
  const room = seedRooms[0];
  for (const [a, b] of [
    ["", "2026-10-02"],
    ["2026-02-30", "2026-03-02"],
    ["2026-10-02", "2026-10-02"],
    ["2026-10-03", "2026-10-02"],
  ]) {
    assert.equal(available(room, a, b, []), false);
  }
});

test("reservation inputs cannot corrupt a folio", () => {
  const stay = seedStays[0];
  for (const patch of [
    { adults: 0 },
    { adults: 1.5 },
    { rate: -1 },
    { rate: Number.NaN },
    { paid: -1 },
    { paid: 99999999 },
    { extras: -1000 },
  ]) {
    assert.notEqual(validateStay({ ...stay, ...patch }, seedRooms, []), null);
  }
});

test("charges must be positive whole TZS amounts", () => {
  for (const amount of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(validCharge(amount), false);
  }
  assert.equal(validCharge(1000), true);
});
