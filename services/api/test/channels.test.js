import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calendarDays,
  inventoryGrid,
  checkSellingRules,
  readiness,
} from "../src/channel-domain.js";
import { bindingFor, createChannex } from "../src/channex.js";

test("inventory counts occupied and blocked rooms once and frees departure nights", () => {
  const rooms = [
    { id: "a", room_type: "Suite" },
    { id: "b", room_type: "Suite", maintenance_open: true },
    { id: "c", room_type: "Double", blocked_reason: "Repair" },
  ];
  const stays = [
    {
      room_id: "a",
      arrival: "2026-10-01",
      departure: "2026-10-03",
      status: "confirmed",
    },
    {
      room_id: "a",
      arrival: "2026-10-03",
      departure: "2026-10-04",
      status: "cancelled",
    },
  ];
  const grid = inventoryGrid(rooms, stays, "2026-10-02", "2026-10-04");
  assert.deepEqual(
    grid.find((r) => r.date === "2026-10-02" && r.room_type === "Suite"),
    {
      date: "2026-10-02",
      room_type: "Suite",
      total: 2,
      available: 0,
      occupied: 1,
      blocked: 1,
    },
  );
  assert.equal(
    grid.find((r) => r.date === "2026-10-03" && r.room_type === "Suite")
      .available,
    1,
  );
  assert.ok(
    grid.every((r) => r.available + r.occupied + r.blocked === r.total),
  );
  for (const range of [
    ["2026-02-30", "2026-03-03"],
    ["2026-10-02", "2026-10-01"],
    ["2026-01-01", "2028-01-01"],
  ])
    assert.throws(() => calendarDays(...range));
});
test("selling restrictions apply to occupied nights and arrival/departure boundaries", () => {
  const base = { stay_date: "2026-10-02", min_stay: 1, max_stay: 365 };
  assert.equal(
    checkSellingRules(
      [{ ...base, stop_sell: true }],
      "2026-10-01",
      "2026-10-03",
    ),
    "stop_sell",
  );
  assert.equal(
    checkSellingRules(
      [{ ...base, stop_sell: true }],
      "2026-10-01",
      "2026-10-02",
    ),
    null,
  );
  assert.equal(
    checkSellingRules(
      [{ ...base, closed_to_arrival: true }],
      "2026-10-02",
      "2026-10-03",
    ),
    "closed_to_arrival",
  );
  assert.equal(
    checkSellingRules(
      [{ ...base, closed_to_departure: true }],
      "2026-10-01",
      "2026-10-02",
    ),
    "closed_to_departure",
  );
  assert.equal(
    checkSellingRules([{ ...base, min_stay: 3 }], "2026-10-02", "2026-10-04"),
    "minimum_stay",
  );
  assert.equal(
    checkSellingRules([{ ...base, max_stay: 1 }], "2026-10-02", "2026-10-04"),
    "maximum_stay",
  );
});
test("credentials are bound to the local hotel, provider property and environment", () => {
  const raw = JSON.stringify({
    local: {
      apiKey: "test-secret",
      propertyId: "remote",
      environment: "staging",
    },
  });
  const c = { external_property_id: "remote", environment: "staging" };
  assert.ok(bindingFor("local", c, raw));
  assert.equal(bindingFor("other", c, raw), null);
  assert.equal(
    bindingFor("local", { ...c, environment: "production" }, raw),
    null,
  );
  assert.equal(
    bindingFor("local", { ...c, external_property_id: "other" }, raw),
    null,
  );
  assert.equal(bindingFor("local", c, "malformed"), null);
});
const binding = {
  apiKey: "test-secret",
  propertyId: "remote",
  environment: "staging",
};
const response = (data) => ({ ok: true, json: async () => data });
test("catalog request is read-only, property-filtered and excludes unexpected provider fields", async () => {
  const calls = [];
  const adapter = createChannex(binding, async (url, options) => {
    calls.push({ url, options });
    if (url.pathname.endsWith("/remote"))
      return response({ data: { id: "remote" } });
    return response({
      data: [
        {
          id: url.pathname.endsWith("room_types") ? "room" : "rate",
          attributes: {
            title: "Suite",
            property_id: "remote",
            room_type_id: "room",
            currency: "TZS",
            secret: "must-not-return",
          },
        },
      ],
      meta: { total: 1 },
    });
  });
  const catalog = await adapter.catalog();
  assert.equal(calls.length, 3);
  assert.ok(
    calls.every(
      (c) =>
        c.url.origin === "https://staging.channex.io" &&
        !c.options.method &&
        c.options.redirect === "error",
    ),
  );
  assert.ok(
    calls
      .slice(1)
      .every((c) => c.url.searchParams.get("filter[property_id]") === "remote"),
  );
  assert.equal(catalog.room_types.length, 1);
  assert.ok(!JSON.stringify(catalog).includes("must-not-return"));
});
test("provider failures are sanitized and cross-property catalogs fail closed", async () => {
  for (const [status, code] of [
    [401, "provider_access_denied"],
    [429, "provider_rate_limited"],
    [500, "provider_request_failed"],
  ]) {
    await assert.rejects(
      createChannex(binding, async () => ({
        ok: false,
        status,
        json: async () => ({ secret: "unsafe" }),
      })).catalog(),
      { message: code },
    );
  }
  await assert.rejects(
    createChannex(binding, async (url) =>
      response({
        data: url.pathname.endsWith("/remote")
          ? { id: "remote" }
          : [
              {
                id: "other",
                attributes: { title: "Other", property_id: "other" },
              },
            ],
      }),
    ).catalog(),
    { message: "provider_property_mismatch" },
  );
  await assert.rejects(
    createChannex(binding, async () => {
      throw new Error("unsafe");
    }).catalog(),
    { message: "provider_unreachable" },
  );
});
test("catalog pagination reads beyond the first hundred records", async () => {
  let pages = 0;
  const adapter = createChannex(binding, async (url) => {
    if (url.pathname.endsWith("/remote"))
      return response({ data: { id: "remote" } });
    if (url.pathname.endsWith("/rate_plans"))
      return response({ data: [], meta: { total: 0 } });
    pages++;
    const page = Number(url.searchParams.get("pagination[page]"));
    return response({
      data: Array.from({ length: page === 1 ? 100 : 1 }, (_, i) => ({
        id: `r${page}-${i}`,
        attributes: { title: "Room", property_id: "remote" },
      })),
      meta: { total: 101 },
    });
  });
  assert.equal((await adapter.catalog()).room_types.length, 101);
  assert.equal(pages, 2);
});
test("current JSON:API relationship IDs are used for property and rate mapping", async () => {
  const adapter = createChannex(binding, async (url) => {
    if (url.pathname.endsWith("/remote"))
      return response({ data: { id: "remote" } });
    return response({
      data: [
        {
          id: "id",
          attributes: { title: "Suite", currency: "TZS" },
          relationships: {
            property: { data: { id: "remote" } },
            room_type: { data: { id: "room" } },
          },
        },
      ],
    });
  });
  const result = await adapter.catalog();
  assert.equal(result.rate_plans[0].room_type_id, "room");
});
test("verification and mappings never imply certified live synchronization", () => {
  const checks = readiness({
    connection: { verified_at: "now", status: "verified" },
    rooms: [{ room_type: "Suite" }],
    plans: [{ id: "p", active: true }],
    roomMappings: [{ room_type: "Suite" }],
    rateMappings: [{ rate_plan_id: "p" }],
    credentialReady: true,
  });
  assert.equal(checks.find((c) => c.key === "certification").ready, false);
  assert.equal(checks.filter((c) => c.ready).length, 6);
});
