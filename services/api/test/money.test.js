import assert from "node:assert/strict";
import test from "node:test";
import {
  settlement,
  documentAmount,
  roundRatio,
  decimalUnits,
} from "../src/money.js";
const validate = (ok, code) => {
  if (!ok) throw new Error(code);
};
const tools = {
  assert: validate,
  choice: (value, choices) => {
    validate(choices.includes(value), "invalid_currency");
    return value;
  },
  amount: (value) => {
    validate(
      Number.isSafeInteger(value) && value > 0 && value <= 100000000000,
      "invalid_amount",
    );
    return value;
  },
};

test("settlement uses exact decimal rounding and preserves the original currency", () => {
  const movement = settlement(
    { currency: "USD", amount: "1.01", tzs_per_unit: "2500.500000" },
    tools,
  );
  assert.equal(movement.amountTzs, 2526);
  assert.equal(movement.originalAmount, "1.01");
  assert.equal(movement.rate, "2500.500000");
  assert.equal(
    settlement(
      { currency: "GBP", amount: "100.25", tzs_per_unit: "3200" },
      tools,
    ).amountTzs,
    320800,
  );
  assert.equal(
    settlement({ amount_tzs: 250000 }, tools).originalAmount,
    "250000.00",
  );
});

test("invalid precision, unsupported currencies, missing rates and mismatched totals are rejected", () => {
  for (const body of [
    { currency: "USD", amount: "1.001", tzs_per_unit: "2500" },
    { currency: "USD", amount: "1.00", tzs_per_unit: "2500.0000001" },
    { currency: "USD", amount: "1.00" },
    { currency: "GBP", amount: "1e2", tzs_per_unit: "3200" },
    { currency: "GBP", amount: "1.00", tzs_per_unit: "0" },
    { currency: "EUR", amount: "1.00", tzs_per_unit: "3000" },
    { currency: "TZS", amount: "1.01" },
    { currency: "USD", amount: "1.00", amount_tzs: 3000, tzs_per_unit: "2500" },
    { currency: "USD", amount: "100000000000", tzs_per_unit: "2500" },
  ])
    assert.throws(() => settlement(body, tools));
});

test("document conversions and refund allocation round signed amounts symmetrically", () => {
  assert.equal(documentAmount(320800, "3200.000000", validate), "100.25");
  assert.equal(documentAmount(-25, "2500.000000", validate), "-0.01");
  assert.equal(documentAmount(0, "3200.000000", validate), "0.00");
  assert.equal(roundRatio(1n, 2n), 1n);
  assert.equal(roundRatio(-1n, 2n), -1n);
  assert.equal(decimalUnits("0001.01", 2, validate), 101n);
  const paid = 2526n,
    original = 101n;
  const cumulative = [34n, 67n, 101n].map((n) =>
    roundRatio(paid * n, original),
  );
  assert.deepEqual(cumulative, [850n, 1676n, 2526n]);
  assert.equal(cumulative.at(-1), paid);
});
