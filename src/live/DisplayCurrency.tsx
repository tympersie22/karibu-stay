import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  createMoneyFormatter,
  defaultCurrency,
  formatTzs,
  readCurrencyPreferences,
  validRateInput,
  type CurrencyPreferences,
  type ForeignCurrency,
} from "./currency";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { WorkspaceIcon as Icon } from "./WorkspaceIcon";

type CurrencyContextValue = {
  preferences: CurrencyPreferences;
  persistent: boolean;
  update: (value: CurrencyPreferences) => void;
};
const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function DisplayCurrencyProvider({
  userKey,
  children,
}: {
  userKey: string;
  children: ReactNode;
}) {
  const storageKey = `karibu-display-currency-v2:${userKey}`;
  const [state, setState] = useState(() => {
    try {
      const value =
        typeof window === "undefined"
          ? null
          : JSON.parse(window.localStorage.getItem(storageKey) ?? "null");
      return { preferences: readCurrencyPreferences(value), persistent: true };
    } catch {
      return { preferences: defaultCurrency, persistent: false };
    }
  });
  const update = (value: CurrencyPreferences) => {
    const preferences = readCurrencyPreferences(value);
    let persistent = true;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(preferences));
    } catch {
      persistent = false;
    }
    setState({ preferences, persistent });
  };
  return (
    <CurrencyContext.Provider value={{ ...state, update }}>
      {children}
    </CurrencyContext.Provider>
  );
}

function useCurrency() {
  const context = useContext(CurrencyContext);
  if (!context) throw new Error("DisplayCurrencyProvider is required");
  return context;
}

export function useCurrencyPreferences() {
  return useCurrency().preferences;
}

export function useDisplayMoney(locale: "en" | "sw", compact = false) {
  const { preferences } = useCurrency();
  return useMemo(
    () => createMoneyFormatter(locale, preferences, compact),
    [locale, preferences, compact],
  );
}

export function CurrencyControl({ locale }: { locale: "en" | "sw" }) {
  const { preferences, persistent, update } = useCurrency();
  const [editing, setEditing] = useState<ForeignCurrency | null>(null);
  const [rate, setRate] = useState("");
  const t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const open = (currency: ForeignCurrency) => {
    setRate(preferences.rates[currency]?.tzsPerUnit.toFixed(6) ?? "");
    setEditing(currency);
  };
  const selectedRate =
    preferences.currency === "TZS"
      ? null
      : preferences.rates[preferences.currency];
  const unit = editing === "GBP" ? "£1" : "$1";
  const valid = validRateInput(rate);
  return (
    <>
      <div className="ks-currency-controls">
        <label>
          <span>{t("Display currency", "Sarafu ya kuonyesha")}</span>
          <select
            value={preferences.currency}
            onChange={(event) => {
              const currency = event.target.value;
              if (currency === "TZS") update({ ...preferences, currency });
              else if (currency === "USD" || currency === "GBP") {
                if (preferences.rates[currency])
                  update({ ...preferences, currency });
                else open(currency);
              }
            }}
          >
            <option value="TZS">TZS · Tsh</option>
            <option value="USD">USD · $</option>
            <option value="GBP">GBP · £</option>
          </select>
        </label>
        <button
          className="ks-currency-rate-button"
          type="button"
          aria-label={t(
            "Display exchange rates",
            "Viwango vya ubadilishaji vya kuonyesha",
          )}
          onClick={() => open(preferences.currency === "GBP" ? "GBP" : "USD")}
        >
          <Icon name="settings" size={17} />
        </button>
      </div>
      {selectedRate && (
        <p className="ks-currency-notice">
          {t("Display only", "Kwa kuonyesha tu")} · {preferences.currency} 1 ={" "}
          {formatTzs(selectedRate.tzsPerUnit, locale)} ·{" "}
          {t("Rate set", "Kiwango kimewekwa")}{" "}
          {new Intl.DateTimeFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }).format(new Date(selectedRate.updatedAt))}{" "}
          · {t("Base accounting: TZS", "Uhasibu wa msingi: TZS")}
          <button
            type="button"
            onClick={() => open(preferences.currency as ForeignCurrency)}
          >
            {t("Edit rate", "Badili kiwango")}
          </button>
        </p>
      )}
      {editing && (
        <WorkspaceDialog
          label={t(
            "Display exchange rates",
            "Viwango vya ubadilishaji vya kuonyesha",
          )}
          onClose={() => setEditing(null)}
        >
          <form
            className="ks-currency-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!valid) return;
              update({
                currency: editing,
                rates: {
                  ...preferences.rates,
                  [editing]: {
                    tzsPerUnit: Number(rate),
                    updatedAt: new Date().toISOString(),
                  },
                },
              });
              setEditing(null);
            }}
          >
            <span className="ks-eyebrow">
              {t("Your financial perspective", "Mtazamo wako wa fedha")}
            </span>
            <h2>
              {t(
                "Choose how you see your hotel.",
                "Chagua jinsi ya kuona hoteli yako.",
              )}
            </h2>
            <p>
              {t(
                "Use your preferred exchange rate to view totals in dollars or pounds. Choose payment and document currencies separately. Base accounting stays in TZS; original payment amounts and document currencies are preserved.",
                "Tumia kiwango unachopendelea kuona jumla kwa dola au pauni. Chagua sarafu ya malipo na hati kando. Uhasibu wa msingi unabaki TZS; kiasi cha awali cha malipo na sarafu za hati vinahifadhiwa.",
              )}
            </p>
            <label>
              {t("Currency to configure", "Sarafu ya kuweka kiwango")}
              <select
                value={editing}
                onChange={(event) =>
                  open(event.target.value as ForeignCurrency)
                }
              >
                <option value="USD">
                  USD · {t("US dollar", "Dola ya Marekani")} ($)
                </option>
                <option value="GBP">
                  GBP · {t("British pound", "Pauni ya Uingereza")} (£)
                </option>
              </select>
            </label>
            <label>
              {t(
                `TZS per ${unit} (${editing})`,
                `TZS kwa ${unit} (${editing})`,
              )}
              <input
                type="number"
                inputMode="decimal"
                min="0.000001"
                max="1000000000"
                step="0.000001"
                value={rate}
                onChange={(event) => setRate(event.target.value)}
                aria-describedby="ks-currency-preview"
                required
              />
            </label>
            <small id="ks-currency-preview" aria-live="polite">
              {valid
                ? `${editing} 1 = ${formatTzs(Number(rate), locale)}`
                : t(
                    "Enter a positive TZS amount for one unit of this currency.",
                    "Weka kiasi cha TZS kilicho zaidi ya sifuri kwa kipimo kimoja cha sarafu hii.",
                  )}
            </small>
            <p className="ks-currency-save-note">
              {persistent
                ? t(
                    "Saved for your account on this browser. Rates are manually configured; they do not update automatically.",
                    "Huhifadhiwa kwa akaunti yako kwenye kivinjari hiki. Viwango huwekwa mwenyewe; havibadilishwi kiotomatiki.",
                  )
                : t(
                    "Browser storage is unavailable. Your choice will last for this session only.",
                    "Hifadhi ya kivinjari haipatikani. Chaguo lako litadumu katika kipindi hiki tu.",
                  )}
            </p>
            {(preferences.rates.USD || preferences.rates.GBP) && (
              <button
                className="ks-currency-reset"
                type="button"
                onClick={() => {
                  update(defaultCurrency);
                  setEditing(null);
                }}
              >
                {t(
                  "Clear both display rates and return to TZS",
                  "Futa viwango vyote viwili vya kuonyesha na rudi TZS",
                )}
              </button>
            )}
            <div className="ks-currency-form-actions">
              <button
                className="ks-button"
                type="button"
                onClick={() => setEditing(null)}
              >
                {t("Cancel", "Ghairi")}
              </button>
              <button
                className="ks-button primary"
                type="submit"
                disabled={!valid}
              >
                {t(
                  `Save & display ${editing}`,
                  `Hifadhi na onyesha ${editing}`,
                )}
              </button>
            </div>
          </form>
        </WorkspaceDialog>
      )}
    </>
  );
}
