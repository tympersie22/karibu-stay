import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { normalizeRevision, validateBooking } from "../src/channel-intake.js";
import { validWebhookSecret, retryDelay } from "../src/channel-sync.js";
import { createChannex } from "../src/channex.js";

const property = randomUUID();
const fixture = () => ({
  id: randomUUID(),
  attributes: {
    property_id: property,
    booking_id: randomUUID(),
    inserted_at: "2026-10-06T08:00:00Z",
    status: "new",
    currency: "TZS",
    amount: "500000.00",
    ota_name: "Booking.com",
    customer: {
      name: "Synthetic",
      surname: "Guest",
      mail: "synthetic@example.invalid",
    },
    rooms: [
      {
        room_type_id: randomUUID(),
        rate_plan_id: randomUUID(),
        checkin_date: "2027-01-01",
        checkout_date: "2027-01-03",
        occupancy: { adults: 2 },
        amount: "500000.00",
        days: { "2027-01-01": "250000.00", "2027-01-02": "250000.00" },
      },
    ],
  },
});
test("booking normalization drops guarantee, notes, provider meta and card fields", () => {
  const row = fixture();
  row.attributes.guarantee = { card_number: "4111111111111111" };
  row.attributes.customer.passport = "sensitive";
  row.attributes.rooms[0].meta = { card: "unsafe" };
  const safe = normalizeRevision(row, property);
  assert.equal(safe.customer.name, "Synthetic Guest");
  assert.ok(!JSON.stringify(safe).includes("4111111111111111"));
  assert.ok(!JSON.stringify(safe).includes("passport"));
  assert.ok(!JSON.stringify(safe).includes("unsafe"));
  assert.doesNotThrow(() => validateBooking(safe));
  assert.throws(
    () => normalizeRevision(row, randomUUID()),
    /property_mismatch/,
  );
});
test("intake never guesses exchange rates, incomplete prices, dates or missing mappings", () => {
  for (const [edit, code] of [
    [(b) => (b.currency = "USD"), "booking_currency_review"],
    [(b) => (b.rooms[0].room_type_id = null), "booking_mapping_required"],
    [(b) => (b.rooms[0].days = {}), "booking_amount_review"],
    [(b) => (b.rooms[0].departure = "2026-02-30"), "booking_dates_review"],
    [(b) => (b.amount = "1.00"), "booking_amount_review"],
  ]) {
    const b = normalizeRevision(fixture(), property);
    edit(b);
    assert.throws(() => validateBooking(b), new RegExp(code));
  }
});
test("webhook authentication and retry delays reject weak/missing secrets and cap backoff", () => {
  const secret = "a".repeat(48);
  assert.ok(validWebhookSecret(secret, secret));
  for (const v of [null, "", "a".repeat(47), "b".repeat(48)])
    assert.equal(validWebhookSecret(v, secret), false);
  assert.equal(validWebhookSecret("short", "short"), false);
  assert.equal(retryDelay(1), 30);
  assert.equal(retryDelay(99), 3600);
});
test("ARI HTTP 200 warnings are failures, amounts stay decimal strings and ACK accepts meta response", async () => {
  const binding = {
    apiKey: "test-only",
    propertyId: property,
    environment: "staging",
  };
  let payload;
  const adapter = createChannex(binding, async (url, opts) => {
    payload = JSON.parse(opts.body);
    return {
      ok: true,
      json: async () => ({
        data: [],
        meta: { warnings: [{ warning: "bad date" }] },
      }),
    };
  });
  await assert.rejects(
    adapter.publish("restrictions", [
      { property_id: property, rate: "250000", date: "2027-01-01" },
    ]),
    /partial_rejection/,
  );
  assert.equal(payload.values[0].rate, "250000");
  await createChannex(binding, async () => ({
    ok: true,
    json: async () => ({ meta: { message: "Success" } }),
  })).acknowledge(randomUUID());
});
