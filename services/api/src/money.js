// Decimal amounts are parsed to scaled integers; ledger arithmetic never uses binary floats.
export const supportedCurrencies = ["TZS", "USD", "GBP"];
const rateScale = 1_000_000n;
export function decimalUnits(value, places, assert, code = "invalid_amount") {
  const raw =
    typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  assert(
    typeof raw === "string" &&
      raw.length <= 32 &&
      new RegExp(`^\\d+(?:\\.\\d{1,${places}})?$`).test(raw),
    code,
  );
  const [whole, fraction = ""] = raw.split(".");
  return (
    BigInt(whole) * 10n ** BigInt(places) + BigInt(fraction.padEnd(places, "0"))
  );
}
export function decimalString(units, places) {
  const negative = units < 0n;
  const raw = (negative ? -units : units).toString().padStart(places + 1, "0");
  return `${negative ? "-" : ""}${raw.slice(0, -places)}.${raw.slice(-places)}`;
}
export function roundRatio(numerator, denominator) {
  const negative = numerator < 0n;
  const absolute = negative ? -numerator : numerator;
  const rounded = (absolute + denominator / 2n) / denominator;
  return negative ? -rounded : rounded;
}
export function exchangeRate(currency, value, assert) {
  if (currency === "TZS") {
    assert(
      value === undefined || value === null || Number(value) === 1,
      "invalid_exchange_rate",
    );
    return "1.000000";
  }
  const units = decimalUnits(value, 6, assert, "invalid_exchange_rate");
  assert(
    units > 0n && units <= 1_000_000_000n * rateScale,
    "invalid_exchange_rate",
  );
  return decimalString(units, 6);
}
export function settlement(body, { assert, choice, amount }) {
  const currency = choice(body.currency ?? "TZS", supportedCurrencies);
  // Backwards compatibility: older clients submit a whole TZS amount.
  const rawAmount =
    body.amount ?? (currency === "TZS" ? body.amount_tzs : undefined);
  const minorUnits = decimalUnits(rawAmount, 2, assert);
  assert(
    minorUnits > 0n && minorUnits <= 100_000_000_000n * 100n,
    "invalid_amount",
  );
  if (currency === "TZS") assert(minorUnits % 100n === 0n, "invalid_amount");
  const rate = exchangeRate(currency, body.tzs_per_unit, assert);
  const rateUnits = decimalUnits(rate, 6, assert);
  const amountTzs = amount(
    Number(roundRatio(minorUnits * rateUnits, 100n * rateScale)),
  );
  if (body.amount_tzs !== undefined && body.amount !== undefined)
    assert(body.amount_tzs === amountTzs, "amount_conversion_mismatch");
  return {
    currency,
    originalAmount: decimalString(minorUnits, 2),
    rate,
    amountTzs,
    minorUnits,
  };
}
export function documentAmount(amountTzs, rate, assert) {
  const units = decimalUnits(rate, 6, assert, "invalid_exchange_rate");
  return decimalString(
    roundRatio(BigInt(amountTzs) * 100n * rateScale, units),
    2,
  );
}
export function originalAmount(entry) {
  return (
    entry.original_amount ?? decimalString(BigInt(entry.amount_tzs) * 100n, 2)
  );
}
