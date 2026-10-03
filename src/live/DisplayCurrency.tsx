import { createContext, useContext, useState, type ReactNode } from "react";
import {
  defaultCurrency,
  formatTzs,
  readCurrencyPreferences,
  validExchangeRate,
  type CurrencyPreferences,
} from "./currency";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { WorkspaceIcon as Icon } from "./WorkspaceIcon";

const CurrencyContext = createContext({
  preferences: defaultCurrency,
  update: (_value: CurrencyPreferences) => {},
});
export function DisplayCurrencyProvider({
  userKey,
  children,
}: {
  userKey: string;
  children: ReactNode;
}) {
  const storageKey = `karibu-display-currency-v1:${userKey}`;
  const [preferences, setPreferences] = useState<CurrencyPreferences>(() => {
    try {
      return readCurrencyPreferences(
        JSON.parse(window.localStorage.getItem(storageKey) ?? "null"),
      );
    } catch {
      return defaultCurrency;
    }
  });
  const update = (value: CurrencyPreferences) => {
    const next = readCurrencyPreferences(value);
    setPreferences(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* Browsers can disable preference storage. */
    }
  };
  return (
    <CurrencyContext.Provider value={{ preferences, update }}>
      {children}
    </CurrencyContext.Provider>
  );
}
export function useDisplayMoney(locale: "en" | "sw", compact = false) {
  const { preferences } = useContext(CurrencyContext);
  return (value: number | string) =>
    formatTzs(value, locale, preferences, compact);
}
export function CurrencyControl({ locale }: { locale: "en" | "sw" }) {
  const { preferences, update } = useContext(CurrencyContext);
  const [editing, setEditing] = useState(false);
  const [rate, setRate] = useState("");
  const t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const open = () => {
    setRate(preferences.tzsPerUsd?.toString() ?? "");
    setEditing(true);
  };
  const valid =
    rate.trim() !== "" &&
    validExchangeRate(Number(rate)) &&
    Number.isFinite(1 / Number(rate));
  return (
    <>
      <div className="ks-currency-controls">
        <label>
          <span>{t("Display currency", "Sarafu ya kuonyesha")}</span>
          <select
            value={preferences.currency}
            onChange={(event) => {
              if (event.target.value === "TZS")
                update({ ...preferences, currency: "TZS" });
              else if (validExchangeRate(preferences.tzsPerUsd))
                update({ ...preferences, currency: "USD" });
              else open();
            }}
          >
            <option value="TZS">TZS · Tsh</option>
            <option value="USD">USD · $</option>
          </select>
        </label>
        <button
          className="ks-currency-rate-button"
          type="button"
          onClick={open}
          aria-label={t(
            "Configure USD exchange rate",
            "Weka kiwango cha ubadilishaji wa USD",
          )}
        >
          <Icon name="settings" size={16} />
        </button>
      </div>
      {preferences.currency === "USD" && (
        <p className="ks-currency-notice" role="status">
          {t("USD display only", "USD kwa kuonyesha tu")} · US$1 ={" "}
          {formatTzs(preferences.tzsPerUsd!, locale)} ·{" "}
          {t("Recorded in TZS", "Hurekodiwa kwa TZS")}
          <button type="button" onClick={open}>
            {t("Edit rate", "Badilisha kiwango")}
          </button>
        </p>
      )}
      {editing && (
        <WorkspaceDialog
          label={t("USD display settings", "Mipangilio ya kuonyesha USD")}
          onClose={() => setEditing(false)}
        >
          <form
            className="ks-currency-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!valid) return;
              update({ currency: "USD", tzsPerUsd: Number(rate) });
              setEditing(false);
            }}
          >
            <span className="ks-eyebrow">
              {t("Your display preferences", "Mapendeleo yako ya kuonyesha")}
            </span>
            <h2>{t("A familiar currency.", "Sarafu unayoifahamu.")}</h2>
            <p>
              {t(
                "Enter the exchange rate you want to use. This changes displayed totals; rates, payments, documents and CSV exports are recorded in TZS.",
                "Weka kiwango cha ubadilishaji unachotaka kutumia. Hii hubadilisha jumla zinazoonyeshwa; bei, malipo, hati na faili za CSV hurekodiwa kwa TZS.",
              )}
            </p>
            <label>
              {t("TZS per US$1", "TZS kwa US$1")}
              <input
                type="number"
                inputMode="decimal"
                min="0.000001"
                step="any"
                value={rate}
                required
                onChange={(event) => setRate(event.target.value)}
                aria-describedby="ks-fx-help"
              />
            </label>
            <small id="ks-fx-help">
              {t(
                "Use a positive rate. Saved for your account in this browser.",
                "Tumia kiwango chanya. Huhifadhiwa kwa akaunti yako katika kivinjari hiki.",
              )}
            </small>
            {preferences.tzsPerUsd !== null && (
              <button
                type="button"
                className="ks-currency-reset"
                onClick={() => {
                  update(defaultCurrency);
                  setEditing(false);
                }}
              >
                {t(
                  "Reset to TZS and clear the exchange rate",
                  "Rudisha TZS na uondoe kiwango cha ubadilishaji",
                )}
              </button>
            )}
            <div className="ks-currency-form-actions">
              <button
                type="button"
                className="ks-button ks-button-secondary"
                onClick={() => setEditing(false)}
              >
                {t("Back", "Rudi")}
              </button>
              <button className="ks-button" type="submit" disabled={!valid}>
                {t("Save & display USD", "Hifadhi na onyesha USD")}
              </button>
            </div>
          </form>
        </WorkspaceDialog>
      )}
    </>
  );
}
