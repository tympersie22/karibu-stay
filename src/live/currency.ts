export type DisplayCurrency = "TZS" | "USD" | "GBP";
export type ForeignCurrency = Exclude<DisplayCurrency, "TZS">;
export type DisplayRate = { tzsPerUnit: number; updatedAt: string };
export type CurrencyPreferences = {
  currency: DisplayCurrency;
  rates: Record<ForeignCurrency, DisplayRate | null>;
};
export const defaultCurrency: CurrencyPreferences = {
  currency: "TZS",
  rates: { USD: null, GBP: null },
};

export function validExchangeRate(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0.000001 &&
    value <= 1_000_000_000
  );
}

function readRate(value: unknown): DisplayRate | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<DisplayRate>;
  if (
    !validExchangeRate(candidate.tzsPerUnit) ||
    typeof candidate.updatedAt !== "string" ||
    !Number.isFinite(Date.parse(candidate.updatedAt))
  )
    return null;
  return { tzsPerUnit: candidate.tzsPerUnit, updatedAt: candidate.updatedAt };
}

export function readCurrencyPreferences(value: unknown): CurrencyPreferences {
  if (!value || typeof value !== "object") return defaultCurrency;
  const candidate = value as Partial<CurrencyPreferences>;
  const rates = {
    USD: readRate(candidate.rates?.USD),
    GBP: readRate(candidate.rates?.GBP),
  };
  const currency =
    candidate.currency === "USD" || candidate.currency === "GBP"
      ? rates[candidate.currency]
        ? candidate.currency
        : "TZS"
      : "TZS";
  return { currency, rates };
}

export function createMoneyFormatter(
  locale: "en" | "sw",
  preferences: CurrencyPreferences = defaultCurrency,
  compact = false,
) {
  const selected = readCurrencyPreferences(preferences);
  const foreign = selected.currency !== "TZS";
  const rate = foreign
    ? selected.rates[selected.currency as ForeignCurrency]!.tzsPerUnit
    : 1;
  const formatter = new Intl.NumberFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
    ...(foreign
      ? {
          style: "currency",
          currency: selected.currency,
          currencyDisplay: "narrowSymbol",
        }
      : {}),
    ...(compact
      ? { notation: "compact", maximumFractionDigits: 1 }
      : foreign
        ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
        : {}),
  });
  return (value: string | number) => {
    if (typeof value === "string" && !value.trim()) return "—";
    const amount = Number(value);
    const displayed = amount / rate;
    if (!Number.isFinite(amount) || !Number.isFinite(displayed)) return "—";
    return `${foreign ? "" : "TZS "}${formatter.format(displayed)}`;
  };
}

export function formatTzs(
  value: string | number,
  locale: "en" | "sw",
  preferences: CurrencyPreferences = defaultCurrency,
  compact = false,
) {
  return createMoneyFormatter(locale, preferences, compact)(value);
}

export function formatCurrencyAmount(
  value: string | number,
  currency: DisplayCurrency,
  locale: "en" | "sw",
) {
  if (currency === "TZS") return formatTzs(value, locale);
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

// Preview uses the same integer rounding policy as the API; the server validates again before posting.
export function settlementPreview(
  amount: string,
  currency: DisplayCurrency,
  rate: string,
): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount) || amount.length > 32) return null;
  const [whole, fraction = ""] = amount.split(".");
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (minor <= 0n || minor > 100_000_000_000n * 100n) return null;
  if (currency === "TZS") {
    return minor % 100n === 0n ? Number(minor / 100n) : null;
  }
  if (!/^\d+(?:\.\d{1,6})?$/.test(rate) || rate.length > 32) return null;
  const [rateWhole, rateFraction = ""] = rate.split(".");
  const scaledRate =
    BigInt(rateWhole) * 1_000_000n + BigInt(rateFraction.padEnd(6, "0"));
  if (scaledRate <= 0n || scaledRate > 1_000_000_000n * 1_000_000n) return null;
  const tzs = (minor * scaledRate + 50_000_000n) / 100_000_000n;
  return tzs > 0n && tzs <= 100_000_000_000n ? Number(tzs) : null;
}

export function validRateInput(value: string) {
  return (
    value.length <= 32 &&
    /^\d+(?:\.\d{1,6})?$/.test(value) &&
    validExchangeRate(Number(value))
  );
}
