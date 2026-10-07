import { useState } from "react";
import { useAuth } from "@clerk/expo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Property } from "./api";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { WorkspaceIcon as Icon } from "./WorkspaceIcon";
import { useDisplayMoney } from "./DisplayCurrency";
import { toCsv } from "./csv";
import "./channels.css";
import { ChannelSyncWeb } from "./ChannelSyncWeb";

type Plan = {
  id: string;
  name: string;
  room_type: string;
  active: boolean;
  nightly_rate_tzs: string;
  min_nights: number;
};
type RoomMap = { room_type: string; external_room_type_id: string };
type RateMap = { rate_plan_id: string; external_rate_plan_id: string };
type State = {
  connection: null | {
    id: string;
    environment: string;
    external_property_id: string | null;
    channels: string[];
    status: string;
    verified_at: string | null;
    last_error: string | null;
    catalog: {
      room_types: { id: string; title: string }[];
      rate_plans: {
        id: string;
        title: string;
        room_type_id: string;
        currency?: string;
      }[];
    };
  };
  rooms: { id: string; number: string; room_type: string }[];
  plans: Plan[];
  roomMappings: RoomMap[];
  rateMappings: RateMap[];
  credentialReady: boolean;
  checks: { key: string; ready: boolean; count?: number }[];
  events: {
    id: string;
    kind: string;
    outcome: string;
    code: string;
    created_at: string;
  }[];
};
type Cell = {
  date: string;
  room_type: string;
  total: number;
  available: number;
  occupied: number;
  blocked: number;
};
type Rule = {
  rate_plan_id: string;
  stay_date: string;
  stop_sell: boolean;
  closed_to_arrival: boolean;
  closed_to_departure: boolean;
  min_stay: number;
  max_stay: number;
};
type Inventory = {
  inventory: Cell[];
  rules: Rule[];
  rates: {
    rate_plan_id: string;
    stay_date: string;
    nightly_rate_tzs: string;
  }[];
};
type Performance = {
  sources: {
    source: string;
    reservations: number;
    room_nights: number;
    revenue_tzs: string;
  }[];
  room_nights: number;
  capacity_nights: number;
  revenue_tzs: number;
  adr_tzs: number;
  revpar_tzs: number;
  occupancy: number;
  cancelled: number;
  arrival_reservations: number;
};
const names: Record<string, string> = {
  booking_com: "Booking.com",
  airbnb: "Airbnb",
  expedia: "Expedia",
  agoda: "Agoda",
  other: "Other channel",
};
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Dar_es_Salaam" }).format(
    new Date(),
  );
const plus = (d: string, n: number) =>
  new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
function download(rows: Record<string, unknown>[], name: string) {
  if (!rows.length) return;
  const url = URL.createObjectURL(
    new Blob([toCsv(rows, Object.keys(rows[0]))], {
      type: "text/csv;charset=utf-8",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function ChannelsWeb({
  base,
  property,
  locale,
  onImports,
  onTools,
}: {
  base: string;
  property: Property;
  locale: "en" | "sw";
  onImports: () => void;
  onTools: () => void;
}) {
  const t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const money = useDisplayMoney(locale),
    { getToken } = useAuth(),
    qc = useQueryClient();
  const [tab, setTab] = useState<
    "overview" | "inventory" | "mapping" | "performance" | "activity" | "sync"
  >("overview");
  const [modal, setModal] = useState<"setup" | "rules" | null>(null);
  const [from, setFrom] = useState(today()),
    [days, setDays] = useState(14);
  const to = plus(from, days);
  const [notice, setNotice] = useState("");
  const state = useQuery({
    queryKey: ["channels", property.id],
    queryFn: () => api<State>(getToken, `${base}/channels`),
    refetchInterval: 30000,
  });
  const inventory = useQuery({
    queryKey: ["channel-inventory", property.id, from, to],
    queryFn: () =>
      api<Inventory>(
        getToken,
        `${base}/channels/inventory?from=${from}&to=${to}`,
      ),
    enabled: tab === "inventory",
    refetchInterval: 30000,
  });
  const report = useQuery({
    queryKey: ["channel-performance", property.id, from, to],
    queryFn: () =>
      api<Performance>(
        getToken,
        `${base}/channels/performance?from=${from}&to=${to}`,
      ),
    enabled: tab === "performance",
  });
  const mutation = useMutation({
    mutationFn: ({ path, body }: { path: string; body: unknown }) =>
      api(getToken, `${base}/channels${path}`, { method: "POST", body }),
    onSuccess: () => {
      setNotice(
        t(
          "Saved. Your workspace is up to date.",
          "Imehifadhiwa. Mfumo wako umesasishwa.",
        ),
      );
      setModal(null);
      setMappingDraft(null);
      void qc.invalidateQueries({ queryKey: ["channels", property.id] });
      void qc.invalidateQueries({
        queryKey: ["channel-inventory", property.id],
      });
    },
    onError: () => setNotice(""),
  });
  const [environment, setEnvironment] = useState("staging"),
    [externalId, setExternalId] = useState(""),
    [selectedChannels, setSelectedChannels] = useState([
      "booking_com",
      "airbnb",
    ]);
  const [mappingDraft, setMappingDraft] = useState<{
    rooms: RoomMap[];
    rates: RateMap[];
  } | null>(null);
  const [rulePlan, setRulePlan] = useState(""),
    [ruleFrom, setRuleFrom] = useState(today()),
    [ruleTo, setRuleTo] = useState(plus(today(), 1));
  const [minStay, setMinStay] = useState("1"),
    [maxStay, setMaxStay] = useState("365");
  const [stopSell, setStopSell] = useState(false),
    [closedArrival, setClosedArrival] = useState(false),
    [closedDeparture, setClosedDeparture] = useState(false);
  const s = state.data,
    connection = s?.connection;
  const label: Record<string, string> = {
    inventory: t("Room inventory", "Vyumba vya hoteli"),
    rates: t("Active rate plans", "Mipango ya bei inayotumika"),
    credentials: t("Secure provider access", "Ufikiaji salama wa mtoa huduma"),
    provider: t("Property verified", "Hoteli imehakikiwa"),
    rooms: t("Room types mapped", "Aina za vyumba zimeunganishwa"),
    plans: t("Rate plans mapped", "Mipango ya bei imeunganishwa"),
    certification: t(
      "Two-way sync & certification",
      "Usawazishaji wa pande mbili na uthibitisho",
    ),
  };
  const explain: Record<string, string> = {
    inventory: t(
      "Create the rooms you actually sell.",
      "Weka vyumba unavyouza.",
    ),
    rates: t(
      "Give each room type an active rate plan.",
      "Weka mpango wa bei kwa kila aina ya chumba.",
    ),
    credentials: t(
      "A property-scoped Channex key must be configured by your system administrator.",
      "Msimamizi wa mfumo aweke ufunguo wa Channex wa hoteli hii.",
    ),
    provider: t(
      "Verify access and load your provider room catalogue.",
      "Hakiki ufikiaji na pakia orodha ya vyumba.",
    ),
    rooms: t(
      "Match each room type once to avoid duplicated inventory.",
      "Unganisha kila aina mara moja ili kuepuka marudio.",
    ),
    plans: t(
      "Match the corresponding TZS plans. Other selling currencies need a separate release.",
      "Unganisha mipango ya TZS. Sarafu nyingine za kuuza zinahitaji toleo jingine.",
    ),
    certification: t(
      "Complete provider certification before activating real OTA connections.",
      "Kamilisha uthibitisho wa mtoa huduma kabla ya kuwasha OTA halisi.",
    ),
  };
  const eventText: Record<string, string> = {
    setup_saved: t("Connection setup saved", "Mipangilio imehifadhiwa"),
    catalog_verified: t(
      "Provider access verified and catalogue refreshed",
      "Ufikiaji umehakikiwa na orodha imesasishwa",
    ),
    mappings_saved: t(
      "Room and rate mapping updated",
      "Muunganisho wa vyumba na bei umesasishwa",
    ),
    selling_rules_saved: t(
      "Selling restrictions updated",
      "Masharti ya kuuza yamesasishwa",
    ),
    provider_access_denied: t(
      "Provider denied access. Review credentials.",
      "Mtoa huduma amekataa ufikiaji. Kagua vitambulisho.",
    ),
    provider_unreachable: t(
      "Provider could not be reached. Try verification again.",
      "Mtoa huduma hafikiki. Jaribu kuhakiki tena.",
    ),
    provider_rate_limited: t(
      "Provider rate limit reached. Wait before retrying.",
      "Kikomo cha maombi kimefikiwa. Subiri kabla ya kurudia.",
    ),
  };
  const openSetup = () => {
    mutation.reset();
    setEnvironment(connection?.environment || "staging");
    setExternalId(connection?.external_property_id || "");
    setSelectedChannels(connection?.channels || ["booking_com", "airbnb"]);
    setModal("setup");
  };
  const dateLabel = (d: string) =>
    new Intl.DateTimeFormat(locale === "sw" ? "sw-TZ" : "en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "Africa/Dar_es_Salaam",
    }).format(new Date(d));
  const tabs = [
    ["overview", t("Connections", "Miunganisho")],
    ["sync", t("Sync & inbox", "Usawazishaji na ujumbe")],
    ["inventory", t("Inventory & rules", "Vyumba na masharti")],
    ["mapping", t("Room mapping", "Kuunganisha vyumba")],
    ["performance", t("Performance", "Utendaji")],
    ["activity", t("Activity", "Matukio")],
  ] as const;
  const activePlans = s?.plans.filter((p) => p.active) || [];
  const maps = mappingDraft || {
    rooms: s?.roomMappings || [],
    rates: s?.rateMappings || [],
  };
  return (
    <div className="ks-channels">
      <div className="ks-page-head">
        <div>
          <span className="ks-eyebrow">{t("DISTRIBUTION", "USAMBAZAJI")}</span>
          <h1>
            {t("Every channel. One clear view.", "Kila njia. Muhtasari mmoja.")}
          </h1>
          <p>
            {t(
              "Bring your availability, rates and booking channels together.",
              "Unganisha upatikanaji, bei na njia zako za nafasi.",
            )}
          </p>
        </div>
        <div className="ks-channel-actions">
          <button className="ks-text-button" onClick={onTools}>
            {t("Hotel tools", "Zana za hoteli")}
          </button>
          <button className="ks-button" onClick={openSetup} disabled={!s}>
            <Icon name="plus" />
            {connection
              ? t("Edit setup", "Hariri mipangilio")
              : t("Set up channels", "Weka miunganisho")}
          </button>
        </div>
      </div>
      <nav
        className="ks-channel-tabs"
        aria-label={t("Channel sections", "Sehemu za miunganisho")}
      >
        {tabs.map(([key, title]) => (
          <button
            key={key}
            aria-current={tab === key ? "page" : undefined}
            onClick={() => {
              setTab(key);
              mutation.reset();
              setNotice("");
            }}
          >
            {title}
          </button>
        ))}
      </nav>
      {notice && (
        <p className="ks-feedback" role="status">
          {notice}
        </p>
      )}
      {mutation.error && (
        <p className="ks-error-text" role="alert">
          {String(mutation.error.message)}
        </p>
      )}
      {state.error && (
        <div className="ks-panel">
          <p role="alert">{state.error.message}</p>
          <button className="ks-button" onClick={() => void state.refetch()}>
            {t("Try again", "Jaribu tena")}
          </button>
        </div>
      )}
      {state.isPending && (
        <div className="ks-channel-loading" role="status">
          {t("Loading channel workspace…", "Tunapakia sehemu ya miunganisho…")}
        </div>
      )}
      {s && (
        <div className="ks-channel-content" key={tab}>
          {tab === "sync" && (
            <ChannelSyncWeb
              base={base}
              propertyId={property.id}
              locale={locale}
            />
          )}
          {tab === "overview" && (
            <>
              <section className="ks-channel-hero">
                <div>
                  <span className="ks-channel-status">
                    <span />
                    {t(
                      "CHANNEX · CONNECTION WORKSPACE",
                      "CHANNEX · SEHEMU YA MIUNGANISHO",
                    )}
                  </span>
                  <h2>
                    {t(
                      "Make room for more arrivals.",
                      "Jiandae kwa wageni zaidi.",
                    )}
                  </h2>
                  <p>
                    {t(
                      "Start with your inventory. Connect your provider, then map each room and rate before your channels go live.",
                      "Anza na vyumba vyako. Unganisha mtoa huduma, kisha linganisha kila chumba na bei kabla ya kuanza.",
                    )}
                  </p>
                  <button
                    className="ks-button ks-button-secondary"
                    onClick={() => setTab("inventory")}
                  >
                    {t("Review availability", "Kagua upatikanaji")}
                    <Icon name="arrow" />
                  </button>
                </div>
                <div className="ks-channel-orbit" aria-hidden="true">
                  <span>B.</span>
                  <span>A</span>
                  <strong>
                    <Icon name="rooms" size={31} />
                    <small>Karibu Stay.</small>
                  </strong>
                  <span>E</span>
                  <span>+{3}</span>
                </div>
              </section>
              <div className="ks-channel-grid">
                <section className="ks-panel">
                  <div className="ks-heading">
                    <div>
                      <h2>
                        {t("Your booking channels", "Njia zako za nafasi")}
                      </h2>
                      <p>
                        {t(
                          "Choose the channels you plan to connect.",
                          "Chagua njia unazopanga kuunganisha.",
                        )}
                      </p>
                    </div>
                    <button className="ks-text-button" onClick={openSetup}>
                      {t("Manage", "Simamia")}
                    </button>
                  </div>
                  {Object.entries(names)
                    .filter(([key]) =>
                      (
                        connection?.channels || [
                          "booking_com",
                          "airbnb",
                          "expedia",
                          "agoda",
                        ]
                      ).includes(key),
                    )
                    .map(([key, name]) => (
                      <div className="ks-channel-row" key={key}>
                        <span
                          className="ks-channel-monogram"
                          aria-hidden="true"
                        >
                          {name[0]}
                          {key === "booking_com" ? "." : ""}
                        </span>
                        <div>
                          <strong>
                            {key === "other"
                              ? t("Other channel", "Njia nyingine")
                              : name}
                          </strong>
                          <small>
                            {t("Through Channex", "Kupitia Channex")}
                          </small>
                        </div>
                        <span className="ks-channel-badge">
                          {t("Not connected", "Haijaunganishwa")}
                        </span>
                      </div>
                    ))}
                  <p className="ks-channel-note">
                    {t(
                      "Calendar imports are delayed and do not synchronize rates or payments. Live OTA access needs a certified provider connection.",
                      "Kalenda huchelewa na hazisawazishi bei au malipo. Ufikiaji wa OTA unahitaji muunganisho uliothibitishwa.",
                    )}
                  </p>
                  <button className="ks-text-button" onClick={onImports}>
                    {t("Open existing CSV imports", "Fungua uingizaji wa CSV")}{" "}
                    →
                  </button>
                </section>
                <section className="ks-panel">
                  <div className="ks-heading">
                    <div>
                      <h2>
                        {t("Ready for connection", "Utayari wa kuunganisha")}
                      </h2>
                      <p>
                        {s.checks.filter((c) => c.ready).length} /{" "}
                        {s.checks.length}{" "}
                        {t("checks complete", "ukaguzi umekamilika")}
                      </p>
                    </div>
                  </div>
                  <ol className="ks-channel-checklist">
                    {s.checks.map((check, i) => (
                      <li key={check.key}>
                        <span className={check.ready ? "is-ready" : ""}>
                          {check.ready ? (
                            <Icon name="check" size={14} />
                          ) : (
                            String(i + 1).padStart(2, "0")
                          )}
                        </span>
                        <div>
                          <strong>{label[check.key]}</strong>
                          <p>{explain[check.key]}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
              <section className="ks-channel-next">
                <Icon name="inbox" size={24} />
                <div>
                  <h3>
                    {t(
                      "Guest conversations and payment collection",
                      "Mazungumzo ya wageni na kupokea malipo",
                    )}
                  </h3>
                  <p>
                    {t(
                      "Open Sync & inbox for booking updates, guest conversations and channel payment controls. Messaging needs provider activation; charges and refunds need an approved merchant connection. OTA payouts and direct-booking checkout are separate integrations.",
                      "Fungua Usawazishaji na ujumbe kuona nafasi, mazungumzo na malipo ya njia. Ujumbe unahitaji kuwezeshwa na mtoa huduma; malipo na marejesho yanahitaji akaunti ya mfanyabiashara iliyoidhinishwa. Malipo ya OTA na nafasi za moja kwa moja ni miunganisho tofauti.",
                    )}
                  </p>
                </div>
              </section>
            </>
          )}
          {(tab === "inventory" || tab === "performance") && (
            <div className="ks-channel-controls">
              <label>
                {t("From", "Kuanzia")}
                <input
                  type="date"
                  value={from}
                  required
                  onChange={(e) => e.target.value && setFrom(e.target.value)}
                />
              </label>
              <label>
                {t("Period", "Kipindi")}
                <select
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                >
                  <option value={14}>{t("14 days", "Siku 14")}</option>
                  <option value={30}>{t("30 days", "Siku 30")}</option>
                  <option value={90}>{t("90 days", "Siku 90")}</option>
                </select>
              </label>
              <span>
                {dateLabel(from)} – {dateLabel(plus(to, -1))}
              </span>
              {tab === "inventory" && (
                <button
                  className="ks-button"
                  disabled={!activePlans.length}
                  onClick={() => {
                    mutation.reset();
                    setRulePlan(activePlans[0]?.id || "");
                    setRuleFrom(from);
                    setRuleTo(to);
                    setMinStay(String(activePlans[0]?.min_nights || 1));
                    setMaxStay("365");
                    setStopSell(false);
                    setClosedArrival(false);
                    setClosedDeparture(false);
                    setModal("rules");
                  }}
                >
                  {t("Set selling rules", "Weka masharti")}
                </button>
              )}
            </div>
          )}
          {tab === "inventory" && (
            <section className="ks-panel">
              <div className="ks-heading">
                <div>
                  <h2>
                    {t(
                      "Available room nights",
                      "Vyumba vinavyopatikana kwa usiku",
                    )}
                  </h2>
                  <p>
                    {t(
                      "One shared pool, with reservations and maintenance already deducted.",
                      "Hesabu moja, baada ya kutoa nafasi na vyumba vya matengenezo.",
                    )}
                  </p>
                </div>
                <button
                  className="ks-text-button"
                  disabled={!inventory.data?.inventory.length}
                  onClick={() =>
                    download(inventory.data!.inventory, "karibu-inventory.csv")
                  }
                >
                  {t("Export CSV", "Pakua CSV")}
                </button>
              </div>
              {inventory.isPending ? (
                <p role="status">
                  {t("Calculating availability…", "Tunahesabu upatikanaji…")}
                </p>
              ) : inventory.error ? (
                <p role="alert">{inventory.error.message}</p>
              ) : !inventory.data?.inventory.length ? (
                <p>
                  {t(
                    "Add rooms to see availability.",
                    "Ongeza vyumba kuona upatikanaji.",
                  )}
                </p>
              ) : (
                <>
                  <div
                    className="ks-channel-table-wrap"
                    tabIndex={0}
                    role="region"
                    aria-label={t(
                      "Availability calendar, scroll horizontally",
                      "Kalenda ya upatikanaji, sogeza upande",
                    )}
                  >
                    <table className="ks-channel-calendar">
                      <caption className="ks-sr-only">
                        {t(
                          "Number of rooms available by date and type",
                          "Idadi ya vyumba kwa tarehe na aina",
                        )}
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">
                            {t("Room type", "Aina ya chumba")}
                          </th>
                          {[
                            ...new Set(
                              inventory.data.inventory.map((c) => c.date),
                            ),
                          ].map((d) => (
                            <th key={d} scope="col">
                              {dateLabel(d)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {[...new Set(s.rooms.map((r) => r.room_type))]
                          .sort()
                          .map((type) => (
                            <tr key={type}>
                              <th scope="row">
                                {type}
                                <small>
                                  {
                                    s.rooms.filter((r) => r.room_type === type)
                                      .length
                                  }{" "}
                                  {t("rooms", "vyumba")}
                                </small>
                              </th>
                              {inventory
                                .data!.inventory.filter(
                                  (c) => c.room_type === type,
                                )
                                .map((c) => (
                                  <td
                                    key={c.date}
                                    className={
                                      c.available === 0
                                        ? "is-full"
                                        : c.available <= 2
                                          ? "is-low"
                                          : ""
                                    }
                                  >
                                    <span
                                      title={`${c.occupied} ${t("booked", "zimehifadhiwa")} · ${c.blocked} ${t("blocked", "zimezuiwa")}`}
                                    >
                                      {c.available}
                                    </span>
                                  </td>
                                ))}
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="ks-channel-note">
                    {t(
                      "Numbers show physical availability. Rate-plan restrictions below can close sales even when a room is available. OTA inventory is not updated in this release.",
                      "Namba ni upatikanaji wa vyumba. Masharti ya bei yanaweza kuzuia mauzo hata chumba kikiwa wazi. Toleo hili halisasishi vyumba vya OTA.",
                    )}
                  </p>
                  <h3>
                    {t(
                      "Selling rules in this period",
                      "Masharti katika kipindi hiki",
                    )}
                  </h3>
                  {inventory.data.rules.length ? (
                    <div className="ks-channel-rule-list">
                      {inventory.data.rules.map((r) => (
                        <div key={r.rate_plan_id + r.stay_date}>
                          <strong>
                            {s.plans.find((p) => p.id === r.rate_plan_id)?.name}
                            <small>{dateLabel(r.stay_date)}</small>
                          </strong>
                          <span>
                            {r.stop_sell
                              ? t("Closed for sale", "Mauzo yamefungwa")
                              : `${r.min_stay}–${r.max_stay} ${t("nights", "usiku")}`}
                            {r.closed_to_arrival &&
                              ` · ${t("No arrivals", "Hakuna kuwasili")}`}
                            {r.closed_to_departure &&
                              ` · ${t("No departures", "Hakuna kuondoka")}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="ks-empty">
                      {t(
                        "No date-specific rules. Your rate-plan minimum stays apply.",
                        "Hakuna masharti maalum ya tarehe. Kiwango cha chini cha mpango wa bei kinatumika.",
                      )}
                    </p>
                  )}
                </>
              )}
            </section>
          )}
          {tab === "mapping" && (
            <section className="ks-panel">
              <div className="ks-heading">
                <div>
                  <h2>
                    {t("A place for every room.", "Mahali pa kila chumba.")}
                  </h2>
                  <p>
                    {t(
                      "Match your hotel inventory to the provider catalogue.",
                      "Linganisha vyumba vya hoteli na orodha ya mtoa huduma.",
                    )}
                  </p>
                </div>
              </div>
              {connection?.status !== "verified" ? (
                <div className="ks-channel-empty">
                  <Icon name="rooms" size={38} />
                  <h3>
                    {t(
                      "Verify your provider first",
                      "Hakiki mtoa huduma kwanza",
                    )}
                  </h3>
                  <p>
                    {t(
                      "Actual provider rooms and rate plans will appear here after access is verified.",
                      "Vyumba na mipango halisi ya mtoa huduma itaonekana baada ya kuhakiki ufikiaji.",
                    )}
                  </p>
                  <button className="ks-button" onClick={openSetup}>
                    {t("Review setup", "Kagua mipangilio")}
                  </button>
                </div>
              ) : (
                <>
                  <div className="ks-channel-map-list">
                    {[...new Set(s.rooms.map((r) => r.room_type))]
                      .sort()
                      .map((type) => (
                        <label key={type}>
                          <strong>
                            {type}
                            <small>
                              {t(
                                "Karibu Stay room type",
                                "Aina ya chumba ya Karibu Stay",
                              )}
                            </small>
                          </strong>
                          <span aria-hidden="true">→</span>
                          <select
                            aria-label={`${t("Map", "Unganisha")} ${type}`}
                            value={
                              maps.rooms.find((m) => m.room_type === type)
                                ?.external_room_type_id || ""
                            }
                            onChange={(e) =>
                              setMappingDraft({
                                ...maps,
                                rooms: [
                                  ...maps.rooms.filter(
                                    (m) => m.room_type !== type,
                                  ),
                                  ...(e.target.value
                                    ? [
                                        {
                                          room_type: type,
                                          external_room_type_id: e.target.value,
                                        },
                                      ]
                                    : []),
                                ],
                                rates: maps.rates.filter(
                                  (m) =>
                                    !activePlans.some(
                                      (p) =>
                                        p.id === m.rate_plan_id &&
                                        p.room_type === type,
                                    ),
                                ),
                              })
                            }
                          >
                            <option value="">
                              {t(
                                "Choose provider room type",
                                "Chagua aina ya chumba",
                              )}
                            </option>
                            {connection.catalog.room_types.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.title}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                  </div>
                  <h3>{t("Rate plans", "Mipango ya bei")}</h3>
                  <div className="ks-channel-map-list">
                    {activePlans.map((plan) => (
                      <label key={plan.id}>
                        <strong>
                          {plan.name}
                          <small>{plan.room_type} · TZS</small>
                        </strong>
                        <span aria-hidden="true">→</span>
                        <select
                          aria-label={`${t("Map rate", "Unganisha bei")} ${plan.name}`}
                          value={
                            maps.rates.find((m) => m.rate_plan_id === plan.id)
                              ?.external_rate_plan_id || ""
                          }
                          onChange={(e) =>
                            setMappingDraft({
                              ...maps,
                              rates: [
                                ...maps.rates.filter(
                                  (m) => m.rate_plan_id !== plan.id,
                                ),
                                ...(e.target.value
                                  ? [
                                      {
                                        rate_plan_id: plan.id,
                                        external_rate_plan_id: e.target.value,
                                      },
                                    ]
                                  : []),
                              ],
                            })
                          }
                        >
                          <option value="">
                            {t(
                              "Choose provider rate plan",
                              "Chagua mpango wa bei",
                            )}
                          </option>
                          {connection.catalog.rate_plans
                            .filter(
                              (p) =>
                                p.room_type_id ===
                                maps.rooms.find(
                                  (m) => m.room_type === plan.room_type,
                                )?.external_room_type_id,
                            )
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title}
                                {p.currency ? ` · ${p.currency}` : ""}
                              </option>
                            ))}
                        </select>
                      </label>
                    ))}
                  </div>
                  <button
                    className="ks-button"
                    disabled={mutation.isPending}
                    onClick={() =>
                      mutation.mutate(
                        { path: "/mappings", body: maps },
                        { onSuccess: () => setMappingDraft(null) },
                      )
                    }
                  >
                    {t("Save mapping", "Hifadhi muunganisho")}
                  </button>
                </>
              )}
            </section>
          )}
          {tab === "performance" &&
            (report.isPending ? (
              <p role="status">
                {t("Preparing performance report…", "Tunatayarisha ripoti…")}
              </p>
            ) : report.error ? (
              <p role="alert">{report.error.message}</p>
            ) : (
              report.data && (
                <>
                  <div className="ks-channel-metrics">
                    {[
                      [
                        t("Occupancy", "Ukaaji"),
                        `${Math.round(report.data.occupancy * 100)}%`,
                      ],
                      [
                        t("Average daily rate", "Wastani wa bei kwa siku"),
                        money(report.data.adr_tzs),
                      ],
                      [
                        t("Revenue per room", "Mapato kwa chumba"),
                        money(report.data.revpar_tzs),
                      ],
                      [
                        t(
                          "Booked room revenue",
                          "Mapato ya vyumba vilivyohifadhiwa",
                        ),
                        money(report.data.revenue_tzs),
                      ],
                    ].map(([title, value]) => (
                      <div key={title}>
                        <small>{title}</small>
                        <strong>{value}</strong>
                      </div>
                    ))}
                  </div>
                  <section className="ks-panel">
                    <div className="ks-heading">
                      <div>
                        <h2>
                          {t(
                            "Where your stays come from",
                            "Chanzo cha nafasi zako",
                          )}
                        </h2>
                        <p>
                          {report.data.room_nights} /{" "}
                          {report.data.capacity_nights}{" "}
                          {t(
                            "room nights booked",
                            "usiku wa vyumba umehifadhiwa",
                          )}
                        </p>
                      </div>
                      <button
                        className="ks-text-button"
                        disabled={!report.data.sources.length}
                        onClick={() =>
                          download(
                            report.data!.sources,
                            "karibu-channel-performance.csv",
                          )
                        }
                      >
                        {t("Export CSV", "Pakua CSV")}
                      </button>
                    </div>
                    {report.data.sources.length ? (
                      report.data.sources.map((row) => (
                        <div className="ks-channel-source" key={row.source}>
                          <strong>
                            {names[row.source] ||
                              {
                                direct: t("Direct", "Moja kwa moja"),
                                walk_in: t("Walk-in", "Bila nafasi ya awali"),
                              }[row.source] ||
                              row.source}
                          </strong>
                          <div>
                            <span
                              style={{
                                width: `${report.data!.revenue_tzs ? (Number(row.revenue_tzs) / report.data!.revenue_tzs) * 100 : 0}%`,
                              }}
                            />
                          </div>
                          <span>
                            {money(row.revenue_tzs)}
                            <small>
                              {row.reservations} {t("stays", "ukaaji")}
                            </small>
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="ks-empty">
                        {t(
                          "No stays in this period.",
                          "Hakuna ukaaji katika kipindi hiki.",
                        )}
                      </p>
                    )}
                    <p className="ks-channel-note">
                      {t(
                        "Booked room revenue by stay date, before commissions and taxes. Capacity uses current room inventory.",
                        "Mapato ya vyumba kwa tarehe ya ukaaji, kabla ya kamisheni na kodi. Uwezo unatumia vyumba vya sasa.",
                      )}
                    </p>
                    <p className="ks-channel-note">
                      {report.data.cancelled} /{" "}
                      {report.data.arrival_reservations}{" "}
                      {t(
                        "reservations arriving in this period were cancelled.",
                        "nafasi zinazowasili kipindi hiki zimeghairiwa.",
                      )}
                    </p>
                  </section>
                </>
              )
            ))}
          {tab === "activity" && (
            <section className="ks-panel">
              <div className="ks-heading">
                <div>
                  <h2>
                    {t(
                      "A clear record of every change.",
                      "Rekodi wazi ya kila mabadiliko.",
                    )}
                  </h2>
                  <p>
                    {t(
                      "Latest 50 setup, verification and restriction events.",
                      "Matukio 50 ya karibuni ya mipangilio, uhakiki na masharti.",
                    )}
                  </p>
                </div>
                <button
                  className="ks-text-button"
                  onClick={() => void state.refetch()}
                >
                  {t("Refresh", "Sasisha")}
                </button>
              </div>
              {s.events.length ? (
                s.events.map((e) => (
                  <div className="ks-channel-event" key={e.id}>
                    <span className={e.outcome === "success" ? "is-ready" : ""}>
                      <Icon
                        name={e.outcome === "success" ? "check" : "clock"}
                      />
                    </span>
                    <div>
                      <strong>
                        {eventText[e.code] ||
                          t(
                            "Provider verification needs attention",
                            "Uhakiki wa mtoa huduma unahitaji umakini",
                          )}
                      </strong>
                      <small>
                        {new Intl.DateTimeFormat(
                          locale === "sw" ? "sw-TZ" : "en-GB",
                          {
                            dateStyle: "medium",
                            timeStyle: "short",
                            timeZone: "Africa/Dar_es_Salaam",
                          },
                        ).format(new Date(e.created_at))}
                      </small>
                    </div>
                  </div>
                ))
              ) : (
                <div className="ks-channel-empty">
                  <Icon name="clock" size={36} />
                  <h3>{t("A fresh start", "Mwanzo mpya")}</h3>
                  <p>
                    {t(
                      "Save your channel setup to begin the activity history.",
                      "Hifadhi mipangilio ili kuanza historia ya matukio.",
                    )}
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      )}
      {modal === "setup" && (
        <WorkspaceDialog
          label={t("Set up channels", "Weka miunganisho")}
          onClose={() => setModal(null)}
          busy={mutation.isPending}
        >
          <div className="ks-channel-dialog">
            <div className="ks-heading">
              <div>
                <span className="ks-eyebrow">CHANNEX</span>
                <h2>
                  {t(
                    "Your connection begins here.",
                    "Muunganisho wako unaanzia hapa.",
                  )}
                </h2>
              </div>
              <button
                className="ks-icon-button"
                aria-label={t("Close setup", "Funga mipangilio")}
                disabled={mutation.isPending}
                onClick={() => setModal(null)}
              >
                <Icon name="close" />
              </button>
            </div>
            <p>
              {t(
                "Choose where your guests book. Save a draft now; add your provider property ID when your account is ready.",
                "Chagua njia za wageni kuweka nafasi. Hifadhi rasimu sasa; ongeza kitambulisho cha hoteli akaunti ikiwa tayari.",
              )}
            </p>
            <form
              className="ks-form"
              onSubmit={(e) => {
                e.preventDefault();
                mutation.mutate({
                  path: "",
                  body: {
                    environment,
                    external_property_id: externalId.trim() || null,
                    channels: selectedChannels,
                  },
                });
              }}
            >
              <fieldset className="ks-channel-choices">
                <legend>{t("Booking channels", "Njia za nafasi")}</legend>
                {Object.entries(names).map(([key, name]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={selectedChannels.includes(key)}
                      onChange={(e) =>
                        setSelectedChannels(
                          e.target.checked
                            ? [...selectedChannels, key]
                            : selectedChannels.filter((c) => c !== key),
                        )
                      }
                    />
                    {key === "other"
                      ? t("Other channel", "Njia nyingine")
                      : name}
                  </label>
                ))}
              </fieldset>
              <label>
                {t("Provider environment", "Mazingira ya mtoa huduma")}
                <select
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value)}
                >
                  <option value="staging">
                    {t(
                      "Channex test account",
                      "Akaunti ya majaribio ya Channex",
                    )}
                  </option>
                  <option value="production">
                    {t(
                      "Channex production account",
                      "Akaunti halisi ya Channex",
                    )}
                  </option>
                </select>
              </label>
              <label>
                {t(
                  "Channex property ID (optional)",
                  "Kitambulisho cha hoteli Channex (si lazima)",
                )}
                <input
                  value={externalId}
                  onChange={(e) => setExternalId(e.target.value)}
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
                />
              </label>
              <p className="ks-channel-note">
                {t(
                  "API keys are configured on the server by your administrator. Changing the provider property or environment clears existing mappings.",
                  "Funguo za API huwekwa kwenye seva na msimamizi. Kubadili hoteli au mazingira ya mtoa huduma hufuta miunganisho iliyopo.",
                )}
              </p>
              {mutation.error && (
                <p role="alert" className="ks-error-text">
                  {mutation.error.message}
                </p>
              )}
              <button
                className="ks-button"
                disabled={mutation.isPending || !selectedChannels.length}
              >
                {mutation.isPending
                  ? t("Saving…", "Tunahifadhi…")
                  : t("Save setup", "Hifadhi mipangilio")}
              </button>
            </form>
            <div className="ks-channel-provider-check">
              <div>
                <strong>
                  {t("Provider access", "Ufikiaji wa mtoa huduma")}
                </strong>
                <p>
                  {s?.credentialReady
                    ? t(
                        "Server credentials are configured. Verify your property catalogue.",
                        "Vitambulisho vimewekwa kwenye seva. Hakiki orodha ya hoteli.",
                      )
                    : t(
                        "Waiting for a property-scoped server credential.",
                        "Tunasubiri kitambulisho cha seva cha hoteli hii.",
                      )}
                </p>
              </div>
              <button
                type="button"
                className="ks-button ks-button-secondary"
                disabled={
                  mutation.isPending ||
                  !s?.credentialReady ||
                  environment !== connection?.environment ||
                  externalId !== connection?.external_property_id
                }
                onClick={() => mutation.mutate({ path: "/verify", body: {} })}
              >
                {t("Verify access", "Hakiki ufikiaji")}
              </button>
            </div>
            <a
              className="ks-text-button"
              href="https://channex.io/start-integration"
              target="_blank"
              rel="noreferrer"
            >
              {t(
                "Channex integration requirements",
                "Mahitaji ya kuunganisha Channex",
              )}{" "}
              ↗
            </a>
          </div>
        </WorkspaceDialog>
      )}
      {modal === "rules" && (
        <WorkspaceDialog
          label={t("Selling rules", "Masharti ya kuuza")}
          onClose={() => setModal(null)}
          busy={mutation.isPending}
        >
          <div className="ks-channel-dialog">
            <div className="ks-heading">
              <h2>
                {t("Set the pace of your stays.", "Panga masharti ya ukaaji.")}
              </h2>
              <button
                className="ks-icon-button"
                aria-label={t("Close rules", "Funga masharti")}
                disabled={mutation.isPending}
                onClick={() => setModal(null)}
              >
                <Icon name="close" />
              </button>
            </div>
            <p>
              {t(
                "These rules apply to rate-plan quotes and direct booking requests. Existing reservations stay in place. OTA publishing is not active.",
                "Masharti haya yanatumika kwa makadirio ya bei na maombi ya moja kwa moja. Nafasi zilizopo zinabaki. OTA hazisasishwi bado.",
              )}
            </p>
            <form
              className="ks-form"
              onSubmit={(e) => {
                e.preventDefault();
                mutation.mutate({
                  path: "/rules",
                  body: {
                    rate_plan_id: rulePlan,
                    from: ruleFrom,
                    to: ruleTo,
                    min_stay: Number(minStay),
                    max_stay: Number(maxStay),
                    stop_sell: stopSell,
                    closed_to_arrival: closedArrival,
                    closed_to_departure: closedDeparture,
                  },
                });
              }}
            >
              <label>
                {t("Rate plan", "Mpango wa bei")}
                <select
                  value={rulePlan}
                  onChange={(e) => {
                    setRulePlan(e.target.value);
                    setMinStay(
                      String(
                        activePlans.find((p) => p.id === e.target.value)
                          ?.min_nights || 1,
                      ),
                    );
                  }}
                >
                  {activePlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.room_type}
                    </option>
                  ))}
                </select>
              </label>
              <div className="ks-form-grid">
                <label>
                  {t("From (inclusive)", "Kuanzia (inajumuishwa)")}
                  <input
                    required
                    type="date"
                    value={ruleFrom}
                    onChange={(e) => setRuleFrom(e.target.value)}
                  />
                </label>
                <label>
                  {t("Until (exclusive)", "Hadi (haijumuishwi)")}
                  <input
                    required
                    type="date"
                    min={plus(ruleFrom || today(), 1)}
                    value={ruleTo}
                    onChange={(e) => setRuleTo(e.target.value)}
                  />
                </label>
                <label>
                  {t("Minimum nights", "Usiku wa chini")}
                  <input
                    type="number"
                    required
                    min={
                      activePlans.find((p) => p.id === rulePlan)?.min_nights ||
                      1
                    }
                    max={365}
                    value={minStay}
                    onChange={(e) => setMinStay(e.target.value)}
                  />
                </label>
                <label>
                  {t("Maximum nights", "Usiku wa juu")}
                  <input
                    type="number"
                    required
                    min={Number(minStay) || 1}
                    max={365}
                    value={maxStay}
                    onChange={(e) => setMaxStay(e.target.value)}
                  />
                </label>
              </div>
              <fieldset className="ks-channel-choices">
                <legend>{t("Restrictions", "Vizuizi")}</legend>
                {[
                  [stopSell, setStopSell, t("Close sales", "Funga mauzo")],
                  [
                    closedArrival,
                    setClosedArrival,
                    t("Close arrivals", "Zuia kuwasili"),
                  ],
                  [
                    closedDeparture,
                    setClosedDeparture,
                    t("Close departures", "Zuia kuondoka"),
                  ],
                ].map(([value, setValue, label]) => (
                  <label key={label as string}>
                    <input
                      type="checkbox"
                      checked={value as boolean}
                      onChange={(e) =>
                        (setValue as (v: boolean) => void)(e.target.checked)
                      }
                    />
                    {label as string}
                  </label>
                ))}
              </fieldset>
              <p className="ks-channel-note">
                {t(
                  "Saving replaces all rules for the selected dates. Minimum and maximum stays are checked on arrival. Up to 90 dates per update.",
                  "Kuhifadhi hubadilisha masharti yote ya tarehe zilizochaguliwa. Idadi ya usiku hukaguliwa siku ya kuwasili. Hadi tarehe 90 kwa mara moja.",
                )}
              </p>
              {mutation.error && (
                <p role="alert" className="ks-error-text">
                  {mutation.error.message}
                </p>
              )}
              <button className="ks-button" disabled={mutation.isPending}>
                {mutation.isPending
                  ? t("Saving…", "Tunahifadhi…")
                  : t("Save selling rules", "Hifadhi masharti")}
              </button>
            </form>
          </div>
        </WorkspaceDialog>
      )}
    </div>
  );
}
