import type { DisplayCurrency } from "./currency";

export function RecordCurrencyFields({
  purpose,
  currency,
  onCurrency,
  rate,
  onRate,
  locale,
  foreignEnabled = true,
}: {
  purpose: "payment" | "document";
  currency: DisplayCurrency;
  onCurrency: (currency: DisplayCurrency) => void;
  rate: string;
  onRate: (rate: string) => void;
  locale: "en" | "sw";
  foreignEnabled?: boolean;
}) {
  const t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const label =
    purpose === "payment"
      ? t("Payment currency", "Sarafu ya malipo")
      : t("Document currency", "Sarafu ya hati");
  return (
    <>
      <label>
        {label}
        <select
          value={currency}
          onChange={(event) =>
            onCurrency(event.target.value as DisplayCurrency)
          }
        >
          <option value="TZS">
            TZS · {t("Tanzanian shilling", "Shilingi ya Tanzania")}
          </option>
          <option value="USD" disabled={!foreignEnabled}>
            USD · {t("US dollar", "Dola ya Marekani")} ($)
          </option>
          <option value="GBP" disabled={!foreignEnabled}>
            GBP · {t("British pound", "Pauni ya Uingereza")} (£)
          </option>
        </select>
      </label>
      {currency !== "TZS" && (
        <>
          <label>
            {purpose === "payment"
              ? t(
                  `Payment rate: TZS per ${currency} 1`,
                  `Kiwango cha malipo: TZS kwa ${currency} 1`,
                )
              : t(
                  `Document rate: TZS per ${currency} 1`,
                  `Kiwango cha hati: TZS kwa ${currency} 1`,
                )}
            <input
              type="number"
              inputMode="decimal"
              min="0.000001"
              max="1000000000"
              step="0.000001"
              required
              value={rate}
              onChange={(event) => onRate(event.target.value)}
            />
          </label>
          <p className="ks-hint">
            {purpose === "payment"
              ? t(
                  "Use the rate agreed when this payment was received. It will be saved with the original amount.",
                  "Tumia kiwango kilichokubaliwa wakati malipo yalipopokelewa. Kitahifadhiwa pamoja na kiasi cha awali.",
                )
              : t(
                  "This currency and rate are fixed when the document is issued. Later display-rate changes will not alter it.",
                  "Sarafu na kiwango hiki huhifadhiwa wakati hati inatolewa. Mabadiliko ya kiwango cha kuonyesha hayataibadilisha.",
                )}
          </p>
        </>
      )}
    </>
  );
}
