import {
  createContext,
  useEffect,
  useContext,
  useMemo,
  useRef,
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
  type DisplayCurrency,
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState<ForeignCurrency | null>(null);
  const [rate, setRate] = useState("");
  const shell = useRef<HTMLDivElement>(null);
  const t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const open = (currency: ForeignCurrency) => {
    setRate(preferences.rates[currency]?.tzsPerUnit.toFixed(6) ?? "");
    setMenuOpen(false);
    setEditing(currency);
  };
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => {
      if (!shell.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", key);
    };
  }, [menuOpen]);
  const symbols: Record<DisplayCurrency, string> = {
    TZS: "TSh",
    USD: "$",
    GBP: "£",
  };
  const currencies: DisplayCurrency[] = ["TZS", "USD", "GBP"];
  const choose = (currency: DisplayCurrency) => {
    if (currency === "TZS" || preferences.rates[currency]) {
      update({ ...preferences, currency });
      setMenuOpen(false);
    } else open(currency);
  };
  const selectedRate =
    preferences.currency === "TZS"
      ? null
      : preferences.rates[preferences.currency];
  const unit = editing === "GBP" ? "£1" : "$1";
  const valid = validRateInput(rate);
  return (
    <>
      <div className="ks-currency-shell" ref={shell}>
        <button
          className="ks-currency-trigger"
          type="button"
          aria-expanded={menuOpen}
          aria-haspopup="dialog"
          aria-controls="ks-currency-menu"
          onClick={() => setMenuOpen((value) => !value)}
        >
          <span className="ks-currency-trigger-mark" aria-hidden="true">
            {symbols[preferences.currency]}
          </span>
          <span className="ks-currency-trigger-copy">
            <small>{t("Display currency", "Sarafu ya kuonyesha")}</small>
            <strong>
              {preferences.currency}
              <span>
                {selectedRate
                  ? `1 = ${formatTzs(selectedRate.tzsPerUnit, locale)}`
                  : t("Base ledger", "Daftari la msingi")}
              </span>
            </strong>
          </span>
          <span
            className={`ks-currency-trigger-chevron ${menuOpen ? "is-open" : ""}`}
          >
            <Icon name="chevron" size={15} />
          </span>
        </button>
        {menuOpen && (
          <div
            className="ks-currency-menu"
            id="ks-currency-menu"
            role="dialog"
            aria-label={t(
              "Choose display currency",
              "Chagua sarafu ya kuonyesha",
            )}
          >
            <div className="ks-currency-menu-head">
              <div>
                <span>{t("YOUR VIEW", "MWONEKANO WAKO")}</span>
                <h3>{t("Display currency", "Sarafu ya kuonyesha")}</h3>
              </div>
              <button
                className="ks-icon-button"
                type="button"
                aria-label={t("Close currency menu", "Funga menyu ya sarafu")}
                onClick={() => setMenuOpen(false)}
              >
                <Icon name="close" size={15} />
              </button>
            </div>
            <p className="ks-currency-menu-intro">
              {t(
                "Change how totals appear. Your TZS ledger and issued records stay unchanged.",
                "Badili jinsi jumla zinavyoonekana. Daftari la TZS na rekodi zilizotolewa hazibadiliki.",
              )}
            </p>
            <div className="ks-currency-options">
              {currencies.map((currency) => {
                const currencyRate =
                  currency === "TZS" ? null : preferences.rates[currency];
                const selected = preferences.currency === currency;
                return (
                  <button
                    className={selected ? "is-selected" : ""}
                    type="button"
                    key={currency}
                    aria-pressed={selected}
                    onClick={() => choose(currency)}
                  >
                    <span className="ks-currency-option-symbol">
                      {symbols[currency]}
                    </span>
                    <span className="ks-currency-option-copy">
                      <strong>
                        {currency}
                        <i>
                          {currency === "TZS"
                            ? t("Tanzanian shilling", "Shilingi ya Tanzania")
                            : currency === "USD"
                              ? t("US dollar", "Dola ya Marekani")
                              : t("British pound", "Pauni ya Uingereza")}
                        </i>
                      </strong>
                      <small>
                        {currency === "TZS"
                          ? t(
                              "Base accounting currency",
                              "Sarafu ya msingi ya uhasibu",
                            )
                          : currencyRate
                            ? `${currency} 1 = ${formatTzs(currencyRate.tzsPerUnit, locale)}`
                            : t(
                                "Set a display rate",
                                "Weka kiwango cha kuonyesha",
                              )}
                      </small>
                    </span>
                    <span className="ks-currency-option-state">
                      <Icon name={selected ? "check" : "chevron"} size={15} />
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="ks-currency-menu-foot">
              <span>
                {selectedRate
                  ? `${t("Rate set", "Kiwango kimewekwa")} ${new Intl.DateTimeFormat(
                      locale === "sw" ? "sw-TZ" : "en-TZ",
                      { day: "numeric", month: "short", year: "numeric" },
                    ).format(new Date(selectedRate.updatedAt))}`
                  : t("TZS is always available", "TZS inapatikana wakati wote")}
              </span>
              <button
                type="button"
                onClick={() =>
                  open(preferences.currency === "GBP" ? "GBP" : "USD")
                }
              >
                <Icon name="settings" size={14} />
                {t("Manage rates", "Simamia viwango")}
              </button>
            </div>
          </div>
        )}
      </div>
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
            <div className="ks-currency-form-head">
              <span className="ks-eyebrow">
                {t("Your financial perspective", "Mtazamo wako wa fedha")}
              </span>
              <button
                className="ks-icon-button"
                type="button"
                aria-label={t("Close rate editor", "Funga uhariri wa kiwango")}
                onClick={() => setEditing(null)}
              >
                <Icon name="close" size={15} />
              </button>
            </div>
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
            <div className="ks-currency-rate-hero" aria-live="polite">
              <span>{symbols[editing]}</span>
              <div>
                <small>
                  {t("Your display rate", "Kiwango chako cha kuonyesha")}
                </small>
                <strong>
                  {valid
                    ? `${editing} 1 = ${formatTzs(Number(rate), locale)}`
                    : `${editing} 1 = —`}
                </strong>
              </div>
            </div>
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
                aria-describedby="ks-currency-guidance"
                required
              />
            </label>
            <small id="ks-currency-guidance">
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
