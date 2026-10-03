import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatTzs,
  readCurrencyPreferences,
  validExchangeRate,
} from "../src/live/currency.ts";

test("USD display divides TZS by the configured rate without changing the ledger value", () => {
  const ledgerAmount = "312500";
  const preferences = { currency: "USD" as const, tzsPerUsd: 2500 };
  assert.equal(formatTzs(ledgerAmount, "en", preferences), "$125.00");
  assert.equal(formatTzs(-12500, "en", preferences), "-$5.00");
  assert.equal(formatTzs(0, "en", preferences), "$0.00");
  assert.equal(ledgerAmount, "312500");
  assert.equal(formatTzs(ledgerAmount, "en"), "TZS 312,500");
});
test("missing, zero, negative and non-finite rates cannot enable USD", () => {
  for (const rate of [null, 0, -2500, 1e-320, Infinity, NaN, "2500"]) {
    assert.equal(validExchangeRate(rate), false);
    assert.equal(
      readCurrencyPreferences({ currency: "USD", tzsPerUsd: rate }).currency,
      "TZS",
    );
  }
  assert.deepEqual(
    readCurrencyPreferences({ currency: "EUR", tzsPerUsd: 2500 }),
    { currency: "TZS", tzsPerUsd: 2500 },
  );
  assert.equal(formatTzs("invalid", "en"), "—");
});
test("Swahili and compact views retain the dollar symbol and use the same conversion", () => {
  const preferences = { currency: "USD" as const, tzsPerUsd: 2500 };
  assert.match(formatTzs(312500, "sw", preferences), /125/);
  assert.match(formatTzs(312500, "sw", preferences), /\$/);
  assert.equal(formatTzs(2500000, "en", preferences, true), "$1.0K");
  assert.equal(
    formatTzs(312500, "en", { ...preferences, tzsPerUsd: null }),
    "TZS 312,500",
  );
});
