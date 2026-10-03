export type DisplayCurrency = "TZS" | "USD";
export type CurrencyPreferences = {
  currency: DisplayCurrency;
  tzsPerUsd: number | null;
};
export const defaultCurrency: CurrencyPreferences = {
  currency: "TZS",
  tzsPerUsd: null,
};
export function validExchangeRate(value: unknown): value is number {
  return (
    typeof value === "number" && Number.isFinite(value) && value >= 0.000001
  );
}
export function readCurrencyPreferences(value: unknown): CurrencyPreferences {
  if (!value || typeof value !== "object") return defaultCurrency;
  const candidate = value as Partial<CurrencyPreferences>;
  const rate = validExchangeRate(candidate.tzsPerUsd)
    ? candidate.tzsPerUsd
    : null;
  return {
    currency: candidate.currency === "USD" && rate ? "USD" : "TZS",
    tzsPerUsd: rate,
  };
}
/** Converts only the displayed value. Ledger amounts always remain in TZS. */
export function formatTzs(
  value: number | string,
  locale: "en" | "sw",
  preferences: CurrencyPreferences = defaultCurrency,
  compact = false,
): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  const usd =
    preferences.currency === "USD" && validExchangeRate(preferences.tzsPerUsd);
  const displayed = usd ? amount / preferences.tzsPerUsd! : amount;
  if (!Number.isFinite(displayed)) return "—";
  const format = new Intl.NumberFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
    ...(usd
      ? { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol" }
      : {}),
    ...(compact ? { notation: "compact", maximumFractionDigits: 1 } : {}),
  }).format(displayed);
  return usd ? format : `TZS ${format}`;
}
