import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultCurrency,
  formatTzs,
  readCurrencyPreferences,
  validExchangeRate,
  type CurrencyPreferences,
} from "../src/live/currency.ts";

const updatedAt = "2026-10-04T09:00:00.000Z";
const preferences: CurrencyPreferences = {
  currency: "USD",
  rates: {
    USD: { tzsPerUnit: 2500, updatedAt },
    GBP: { tzsPerUnit: 3200, updatedAt },
  },
};

test("USD and GBP independently divide the TZS ledger by their configured rates", () => {
  const rawLedgerAmount = 320000;
  assert.equal(formatTzs(rawLedgerAmount, "en", preferences), "$128.00");
  assert.equal(
    formatTzs(rawLedgerAmount, "en", { ...preferences, currency: "GBP" }),
    "£100.00",
  );
  assert.equal(
    formatTzs(rawLedgerAmount, "en", { ...preferences, currency: "TZS" }),
    "TZS 320,000",
  );
  assert.equal(rawLedgerAmount, 320000);
  assert.equal(preferences.rates.USD!.tzsPerUnit, 2500);
});

test("refunds, zero balances and fractional conversions round only their displayed values", () => {
  assert.equal(formatTzs(-12500, "en", preferences), "-$5.00");
  assert.equal(
    formatTzs(-6400, "en", { ...preferences, currency: "GBP" }),
    "-£2.00",
  );
  assert.equal(formatTzs(0, "en", preferences), "$0.00");
  assert.equal(formatTzs(1, "en", preferences), "$0.00");
  assert.equal(
    formatTzs(321999, "en", { ...preferences, currency: "GBP" }),
    "£100.62",
  );
});

test("an unconfigured or invalid currency never borrows the other currency's rate", () => {
  for (const currency of ["USD", "GBP"] as const) {
    const opposite = currency === "USD" ? "GBP" : "USD";
    for (const tzsPerUnit of [
      0,
      -2,
      Infinity,
      NaN,
      0.00000001,
      1e12,
      "2500",
      null,
    ]) {
      const parsed = readCurrencyPreferences({
        currency,
        rates: {
          [currency]: { tzsPerUnit, updatedAt },
          [opposite]: preferences.rates[opposite],
        },
      });
      assert.equal(parsed.currency, "TZS");
      assert.equal(parsed.rates[currency], null);
      assert.deepEqual(parsed.rates[opposite], preferences.rates[opposite]);
      assert.equal(formatTzs(320000, "en", parsed), "TZS 320,000");
    }
  }
  assert.equal(validExchangeRate(0.000001), true);
  assert.equal(validExchangeRate(2500.75), true);
});

test("saved preferences restore both rates and their dates; corrupt and legacy values fall back to TZS", () => {
  assert.deepEqual(
    readCurrencyPreferences(JSON.parse(JSON.stringify(preferences))),
    preferences,
  );
  for (const value of [
    null,
    "invalid",
    [],
    { currency: "USD", tzsPerUsd: 2500 },
    {
      currency: "GBP",
      rates: { GBP: { tzsPerUnit: 3200, updatedAt: "bad-date" } },
    },
  ]) {
    assert.deepEqual(readCurrencyPreferences(value), defaultCurrency);
  }
  assert.equal(
    readCurrencyPreferences({ ...preferences, currency: "EUR" }).currency,
    "TZS",
  );
});

test("English and Swahili use dollar/pound symbols, with compact values for dashboard charts", () => {
  for (const locale of ["en", "sw"] as const) {
    assert.match(formatTzs(320000, locale, preferences), /\$/);
    assert.match(
      formatTzs(320000, locale, { ...preferences, currency: "GBP" }),
      /£/,
    );
  }
  assert.equal(formatTzs(2500000, "en", preferences, true), "$1.0K");
  assert.equal(
    formatTzs(3200000, "en", { ...preferences, currency: "GBP" }, true),
    "£1.0K",
  );
});

test("missing, malformed and overflowing amounts are never displayed as valid money", () => {
  for (const value of ["", " ", "invalid", "Infinity", Infinity, NaN]) {
    assert.equal(formatTzs(value, "en", preferences), "—");
  }
  assert.equal(
    formatTzs(Number.MAX_VALUE, "en", {
      currency: "GBP",
      rates: { USD: null, GBP: { tzsPerUnit: 0.000001, updatedAt } },
    }),
    "—",
  );
  assert.equal(formatTzs(320000, "en"), "TZS 320,000");
});

test("payment previews validate currency precision and use exact whole-TZS rounding", async () => {
  const { settlementPreview, validRateInput, formatCurrencyAmount } =
    await import("../src/live/currency.ts");
  assert.equal(settlementPreview("1.01", "USD", "2500.500000"), 2526);
  assert.equal(settlementPreview("100.25", "GBP", "3200"), 320800);
  assert.equal(settlementPreview("100.01", "TZS", "1"), null);
  assert.equal(settlementPreview("1.001", "USD", "2500"), null);
  assert.equal(settlementPreview("100", "GBP", ""), null);
  assert.equal(settlementPreview("100", "USD", "2500.0000001"), null);
  assert.equal(validRateInput("2500.123456"), true);
  assert.equal(validRateInput("2500.1234567"), false);
  assert.equal(formatCurrencyAmount("-100.25", "GBP", "en"), "-£100.25");
});
