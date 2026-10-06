import { useState } from "react";
import { useDisplayMoney } from "./DisplayCurrency";
import { formatCurrencyAmount, type DisplayCurrency } from "./currency";
import { useAuth } from "@clerk/expo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Property, type Room } from "./api";
import { parseCsv, toCsv } from "./csv";

type RatePlan = {
  id: string;
  name: string;
  room_type: string;
  nightly_rate_tzs: string;
  min_nights: number;
  active: boolean;
  public_visible: boolean;
};
type Ticket = {
  id: string;
  room_number: string;
  title: string;
  priority: string;
  status: string;
  notes: string;
};
type Inquiry = {
  id: string;
  room_number: string;
  guest_name: string;
  guest_email: string;
  arrival: string;
  departure: string;
  quoted_total_tzs: string;
  status: string;
};
type Batch = {
  id: string;
  provider: string;
  created_at: string;
  lines: number;
  matched: number;
  exceptions: number;
};
type ReconciliationLine = {
  id: string;
  external_reference: string;
  payment_method: string;
  amount_tzs: string;
  settlement_currency?: DisplayCurrency;
  original_amount?: string;
  result: "matched" | "unmatched" | "ambiguous" | "already_matched";
};
type Site = {
  slug: string;
  tagline_en: string;
  tagline_sw: string;
  description_en: string;
  description_sw: string;
  contact_email: string;
  preview_url?: string;
  published: boolean;
  booking_enabled: boolean;
};
type Report = {
  from: string;
  to: string;
  room_nights: number;
  room_capacity_nights: number;
  booked_room_revenue_tzs: number;
  payment_totals: { kind: string; total_tzs: string }[];
  payment_currency_totals?: {
    kind: string;
    settlement_currency: DisplayCurrency;
    original_amount: string;
  }[];
  arrivals_by_source: { source: string; count: number }[];
  open_balance_tzs: string;
  basis: string;
};
type Section =
  | "channels"
  | "rates"
  | "maintenance"
  | "inquiries"
  | "ota"
  | "reconciliation"
  | "reports"
  | "website";
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Dar_es_Salaam" }).format(
    new Date(),
  );
const plusDays = (value: string, days: number) =>
  new Date(Date.parse(value) + days * 86400000).toISOString().slice(0, 10);
const uuid = () => globalThis.crypto.randomUUID();

export function OperationsWeb({
  base,
  property,
  rooms,
  locale,
  initialSection = "rates",
  onSectionChange,
  onWorkOrder,
}: {
  base: string;
  property: Property;
  rooms: Room[];
  locale: "en" | "sw";
  initialSection?: Section;
  onSectionChange?: (section: Section) => void;
  onWorkOrder?: (id: string) => void;
}) {
  const { getToken } = useAuth();
  const qc = useQueryClient();
  const t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const money = useDisplayMoney(locale);
  const canManage = ["owner", "manager"].includes(property.role);
  const canFinance = ["owner", "manager", "finance"].includes(property.role);
  const canDesk = ["owner", "manager", "front_desk"].includes(property.role);
  const sections = (
    [
      ["channels", t("Channels", "Miunganisho"), canManage],
      ["rates", t("Rates", "Bei"), true],
      ["maintenance", t("Maintenance", "Matengenezo"), true],
      ["inquiries", t("Booking requests", "Maombi ya nafasi"), canDesk],
      ["ota", t("OTA imports", "Uingizaji wa OTA"), canManage],
      [
        "reconciliation",
        t("Reconciliation", "Ulinganisho wa malipo"),
        canFinance,
      ],
      ["reports", t("Reports", "Ripoti"), canFinance],
      ["website", t("Public site", "Tovuti ya umma"), canManage],
    ] as const
  ).filter((item) => item[2]);
  const [section, setSection] = useState<Section>(initialSection);
  const [notice, setNotice] = useState<{
    text: string;
    error?: boolean;
  } | null>(null);
  const [planName, setPlanName] = useState("");
  const [planType, setPlanType] = useState("");
  const [planRate, setPlanRate] = useState("");
  const [planMin, setPlanMin] = useState("1");
  const [planPublic, setPlanPublic] = useState(false);
  const [calendarPlan, setCalendarPlan] = useState("");
  const [calendarDate, setCalendarDate] = useState(today());
  const [calendarRate, setCalendarRate] = useState("");
  const [ticketRoom, setTicketRoom] = useState("");
  const [ticketTitle, setTicketTitle] = useState("");
  const [ticketNotes, setTicketNotes] = useState("");
  const [ticketPriority, setTicketPriority] = useState("normal");
  const [ticketQuery, setTicketQuery] = useState("");
  const [ticketStatus, setTicketStatus] = useState("all");
  const [ticketSort, setTicketSort] = useState("priority");
  const [inquiryQuery, setInquiryQuery] = useState("");
  const [inquiryStatus, setInquiryStatus] = useState("all");
  const [inquirySort, setInquirySort] = useState("arrival");
  const [otaCsv, setOtaCsv] = useState("");
  const [otaPreview, setOtaPreview] = useState<Record<string, string>[]>([]);
  const [otaResults, setOtaResults] = useState<
    { external_id: string; status: string; reason?: string }[]
  >([]);
  const [settlementCsv, setSettlementCsv] = useState("");
  const [settlementProvider, setSettlementProvider] = useState("");
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [reportFrom, setReportFrom] = useState(plusDays(today(), -30));
  const [reportTo, setReportTo] = useState(plusDays(today(), 1));
  const [siteForm, setSiteForm] = useState<Site>({
    slug: "",
    tagline_en: "",
    tagline_sw: "",
    description_en: "",
    description_sw: "",
    contact_email: "",
    published: false,
    booking_enabled: false,
  });
  const [siteEdited, setSiteEdited] = useState(false);
  const rates = useQuery({
    queryKey: ["ops-rates", property.id],
    queryFn: () =>
      api<{
        plans: RatePlan[];
        calendar: {
          rate_plan_id: string;
          stay_date: string;
          nightly_rate_tzs: string;
        }[];
      }>(getToken, `${base}/rates`),
  });
  const maintenance = useQuery({
    queryKey: ["ops-maintenance", property.id],
    queryFn: () => api<{ tickets: Ticket[] }>(getToken, `${base}/maintenance`),
  });
  const inquiries = useQuery({
    queryKey: ["ops-inquiries", property.id],
    queryFn: () => api<{ inquiries: Inquiry[] }>(getToken, `${base}/inquiries`),
    enabled: canDesk,
  });
  const visibleTickets = (maintenance.data?.tickets ?? [])
    .filter((ticket) => {
      const query = ticketQuery.trim().toLowerCase();
      const matchesQuery =
        !query ||
        `${ticket.room_number} ${ticket.title} ${ticket.notes}`
          .toLowerCase()
          .includes(query);
      return (
        matchesQuery &&
        (ticketStatus === "all" || ticket.status === ticketStatus)
      );
    })
    .sort((a, b) => {
      if (ticketSort === "room")
        return a.room_number.localeCompare(b.room_number, undefined, {
          numeric: true,
        });
      if (ticketSort === "status") return a.status.localeCompare(b.status);
      const weight = (priority: string) =>
        ({ urgent: 0, normal: 1, low: 2 })[priority] ?? 3;
      return weight(a.priority) - weight(b.priority);
    });
  const visibleInquiries = (inquiries.data?.inquiries ?? [])
    .filter((item) => {
      const query = inquiryQuery.trim().toLowerCase();
      const matchesQuery =
        !query ||
        `${item.guest_name} ${item.guest_email} ${item.room_number}`
          .toLowerCase()
          .includes(query);
      return (
        matchesQuery &&
        (inquiryStatus === "all" || item.status === inquiryStatus)
      );
    })
    .sort((a, b) => {
      if (inquirySort === "guest")
        return a.guest_name.localeCompare(b.guest_name);
      if (inquirySort === "amount")
        return Number(b.quoted_total_tzs) - Number(a.quoted_total_tzs);
      return a.arrival.localeCompare(b.arrival);
    });
  const imports = useQuery({
    queryKey: ["ops-imports", property.id],
    queryFn: () =>
      api<{
        imports: {
          id: string;
          source: string;
          external_id: string;
          guest_name: string;
        }[];
      }>(getToken, `${base}/ota-imports`),
    enabled: canManage,
  });
  const reconciliation = useQuery({
    queryKey: ["ops-reconciliation", property.id],
    queryFn: () =>
      api<{ batches: Batch[] }>(getToken, `${base}/reconciliation`),
    enabled: canFinance,
  });
  const batchDetail = useQuery({
    queryKey: ["ops-reconciliation-detail", property.id, selectedBatchId],
    queryFn: () =>
      api<{ batch: Batch; lines: ReconciliationLine[] }>(
        getToken,
        `${base}/reconciliation/${selectedBatchId}`,
      ),
    enabled: canFinance && !!selectedBatchId,
  });
  const report = useQuery({
    queryKey: ["ops-report", property.id, reportFrom, reportTo],
    queryFn: () =>
      api<{ report: Report }>(
        getToken,
        `${base}/reports/operations?from=${reportFrom}&to=${reportTo}`,
      ),
    enabled: canFinance && reportFrom < reportTo,
  });
  const site = useQuery({
    queryKey: ["ops-site", property.id],
    queryFn: () => api<{ site: Site | null }>(getToken, `${base}/public-site`),
    enabled: canManage,
  });
  const shownSite = siteEdited ? siteForm : (site.data?.site ?? siteForm);
  const updateSite = (key: keyof Site, value: string) => {
    setSiteForm({ ...shownSite, [key]: value });
    setSiteEdited(true);
  };
  const action = useMutation({
    mutationFn: ({
      path,
      body,
      method,
      requestKey,
    }: {
      path: string;
      body?: unknown;
      method?: "POST" | "PATCH";
      requestKey?: string;
    }) =>
      api<Record<string, unknown>>(getToken, path, {
        method: method ?? "POST",
        body,
        requestKey,
      }),
    onSuccess: () => {
      setNotice({
        text: t(
          "Saved. The team can see the update.",
          "Imehifadhiwa. Timu inaweza kuona mabadiliko.",
        ),
      });
      for (const key of [
        "workspace",
        "work-order",
        "ops-rates",
        "ops-maintenance",
        "ops-inquiries",
        "ops-imports",
        "ops-reconciliation",
        "ops-reconciliation-detail",
        "ops-report",
        "ops-site",
        "web-rooms",
        "web-stays",
        "web-folio",
      ]) {
        void qc.invalidateQueries({ queryKey: [key, property.id] });
      }
    },
    onError: (error) =>
      setNotice({
        text: error instanceof Error ? error.message : String(error),
        error: true,
      }),
  });
  const run = (
    path: string,
    body?: unknown,
    after?: (result: Record<string, unknown>) => void,
    method: "POST" | "PATCH" = "POST",
    requestKey?: string,
  ) => {
    setNotice(null);
    action.mutate(
      { path, body, method, requestKey },
      { onSuccess: (result) => after?.(result) },
    );
  };
  const download = (name: string, contents: string) => {
    const url = URL.createObjectURL(
      new Blob([contents], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const saveCsv = (kind: "ota" | "settlement") => {
    try {
      const parsed = kind === "ota" ? otaPreview : parseCsv(settlementCsv);
      if (kind === "ota") {
        if (!parsed.length)
          throw new Error(
            t(
              "Review the CSV before importing.",
              "Kagua CSV kabla ya kuingiza.",
            ),
          );
        const rows = parsed.map((row) => ({
          source: row.source,
          external_id: row.external_id,
          room_number: row.room_number,
          guest_name: row.guest_name,
          guest_email: row.guest_email || null,
          arrival: row.arrival,
          departure: row.departure,
          adults: Number(row.adults),
          nightly_rate_tzs: Number(row.nightly_rate_tzs),
          guest_locale: row.guest_locale || "en",
        }));
        run(`${base}/ota-imports`, { rows }, (result) => {
          setOtaResults(result.results as typeof otaResults);
          setOtaPreview([]);
        });
      } else {
        if (parsed.length > 100)
          throw new Error(
            t(
              "Use at most 100 lines per batch.",
              "Tumia mistari isiyozidi 100 kwa kundi.",
            ),
          );
        const lines = parsed.map((row) => ({
          reference: row.reference,
          method: row.method,
          ...(row.currency && row.currency !== "TZS"
            ? {
                currency: row.currency,
                amount: row.amount,
                tzs_per_unit: row.tzs_per_unit,
              }
            : { amount_tzs: Number(row.amount_tzs ?? row.amount) }),
        }));
        run(
          `${base}/reconciliation`,
          { provider: settlementProvider, lines },
          undefined,
          "POST",
          uuid(),
        );
      }
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : String(error),
        error: true,
      });
    }
  };
  const reviewOta = () => {
    try {
      const rows = parseCsv(otaCsv);
      if (rows.length > 25)
        throw new Error(
          t(
            "Use at most 25 rows per import.",
            "Tumia mistari isiyozidi 25 kwa uingizaji.",
          ),
        );
      const required = [
        "source",
        "external_id",
        "room_number",
        "guest_name",
        "arrival",
        "departure",
        "adults",
        "nightly_rate_tzs",
      ];
      if (required.some((column) => !(column in rows[0])))
        throw new Error(
          t(
            "The CSV is missing required columns.",
            "CSV inakosa safu zinazohitajika.",
          ),
        );
      setOtaPreview(rows);
      setNotice(null);
    } catch (error) {
      setOtaPreview([]);
      setNotice({
        text: error instanceof Error ? error.message : String(error),
        error: true,
      });
    }
  };
  const exportFiscal = async () => {
    try {
      const result = await api<{ entries: Record<string, unknown>[] }>(
        getToken,
        `${base}/reports/fiscal-export?from=${reportFrom}&to=${reportTo}`,
      );
      download(
        `karibu-accounting-${reportFrom}-${reportTo}.csv`,
        toCsv(result.entries, [
          "id",
          "created_at",
          "kind",
          "amount_tzs",
          "settlement_currency",
          "original_amount",
          "tzs_per_unit",
          "payment_method",
          "external_reference",
          "description",
          "reservation_id",
          "guest_name",
          "arrival",
          "departure",
        ]),
      );
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : String(error),
        error: true,
      });
    }
  };
  const formatDate = (value: string) => value.slice(0, 10);

  return (
    <div className="ks-operations">
      <div className="ks-page-head">
        <div>
          <span className="ks-eyebrow">
            {t("Hotel controls", "Udhibiti wa hoteli")}
          </span>
          <h1>
            {sections.find((item) => item[0] === section)?.[1] ??
              t("Operations", "Uendeshaji")}
          </h1>
          <p>
            {t(
              "Rates, requests and records in one calm workspace.",
              "Bei, maombi na rekodi katika sehemu moja tulivu.",
            )}
          </p>
        </div>
      </div>
      <div
        className="ks-ops-tabs"
        role="tablist"
        aria-label={t("Operations sections", "Sehemu za uendeshaji")}
      >
        {sections.map(([key, label]) => (
          <button
            role="tab"
            aria-selected={section === key}
            key={key}
            type="button"
            onClick={() => {
              setSection(key);
              onSectionChange?.(key);
              setNotice(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {notice && (
        <div
          className={`ks-feedback ${notice.error ? "ks-feedback-error" : ""}`}
          role={notice.error ? "alert" : "status"}
        >
          {notice.text}
        </div>
      )}

      {section === "rates" && (
        <div className="ks-ops-grid">
          <section className="ks-panel">
            <h2>{t("Rate plans", "Mipango ya bei")}</h2>
            <p className="ks-hint">
              {t(
                "Changes affect future quotes. Confirmed stays keep their original rate snapshot.",
                "Mabadiliko yanaathiri makadirio yajayo. Nafasi zilizothibitishwa zinabaki na bei ya awali.",
              )}
            </p>
            {rates.isPending ? (
              <p>{t("Loading…", "Inapakia…")}</p>
            ) : rates.error ? (
              <p role="alert">{String(rates.error)}</p>
            ) : rates.data?.plans.length ? (
              rates.data.plans.map((plan) => (
                <RateCard
                  key={`${plan.id}-${plan.nightly_rate_tzs}-${plan.public_visible}`}
                  plan={plan}
                  money={money}
                  canManage={canManage}
                  t={t}
                  busy={action.isPending}
                  save={(body) =>
                    run(`${base}/rates/${plan.id}`, body, undefined, "PATCH")
                  }
                />
              ))
            ) : (
              <p className="ks-empty">
                {t(
                  "No rate plans yet. Room base rates remain staff-only.",
                  "Hakuna mpango wa bei bado. Bei za msingi zinaonekana kwa wafanyakazi tu.",
                )}
              </p>
            )}
          </section>
          {canManage && (
            <div className="ks-ops-stack">
              <section className="ks-panel">
                <h2>{t("Add a rate plan", "Ongeza mpango wa bei")}</h2>
                <form
                  className="ks-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    run(
                      `${base}/rates`,
                      {
                        name: planName,
                        room_type: planType,
                        nightly_rate_tzs: Number(planRate),
                        min_nights: Number(planMin),
                        public_visible: planPublic,
                      },
                      () => {
                        setPlanName("");
                        setPlanRate("");
                      },
                    );
                  }}
                >
                  <label>
                    {t("Name", "Jina")}
                    <input
                      required
                      minLength={2}
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      placeholder="Flexible"
                    />
                  </label>
                  <label>
                    {t("Room type", "Aina ya chumba")}
                    <select
                      required
                      value={planType}
                      onChange={(e) => setPlanType(e.target.value)}
                    >
                      <option value="">
                        {t("Choose room type", "Chagua aina ya chumba")}
                      </option>
                      {[...new Set(rooms.map((room) => room.room_type))].map(
                        (type) => (
                          <option key={type}>{type}</option>
                        ),
                      )}
                    </select>
                  </label>
                  <div className="ks-form-pair">
                    <label>
                      {t("Nightly TZS", "TZS kwa usiku")}
                      <input
                        type="number"
                        min="1"
                        required
                        value={planRate}
                        onChange={(e) => setPlanRate(e.target.value)}
                      />
                    </label>
                    <label>
                      {t("Minimum nights", "Usiku wa chini")}
                      <input
                        type="number"
                        min="1"
                        max="30"
                        required
                        value={planMin}
                        onChange={(e) => setPlanMin(e.target.value)}
                      />
                    </label>
                  </div>
                  <label className="ks-check">
                    <input
                      type="checkbox"
                      checked={planPublic}
                      onChange={(e) => setPlanPublic(e.target.checked)}
                    />{" "}
                    {t("Show on public site", "Onyesha kwenye tovuti ya umma")}
                  </label>
                  <button className="ks-button" disabled={action.isPending}>
                    {t("Save plan", "Hifadhi mpango")}
                  </button>
                </form>
              </section>
              <section className="ks-panel">
                <h2>{t("Date-specific rate", "Bei ya tarehe maalum")}</h2>
                <form
                  className="ks-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    run(
                      `${base}/rates/${calendarPlan}/calendar`,
                      {
                        stay_date: calendarDate,
                        nightly_rate_tzs: Number(calendarRate),
                      },
                      () => setCalendarRate(""),
                    );
                  }}
                >
                  <label>
                    {t("Plan", "Mpango")}
                    <select
                      required
                      value={calendarPlan}
                      onChange={(e) => setCalendarPlan(e.target.value)}
                    >
                      <option value="">
                        {t("Choose plan", "Chagua mpango")}
                      </option>
                      {rates.data?.plans.map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {plan.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="ks-form-pair">
                    <label>
                      {t("Stay date", "Tarehe ya ukaaji")}
                      <input
                        type="date"
                        min={today()}
                        required
                        value={calendarDate}
                        onChange={(e) => setCalendarDate(e.target.value)}
                      />
                    </label>
                    <label>
                      {t("Nightly TZS", "TZS kwa usiku")}
                      <input
                        type="number"
                        min="1"
                        required
                        value={calendarRate}
                        onChange={(e) => setCalendarRate(e.target.value)}
                      />
                    </label>
                  </div>
                  <button className="ks-button" disabled={action.isPending}>
                    {t("Set rate", "Weka bei")}
                  </button>
                </form>
              </section>
            </div>
          )}
        </div>
      )}

      {section === "maintenance" && (
        <div className="ks-ops-grid">
          <section className="ks-panel">
            <h2>{t("Maintenance board", "Ubao wa matengenezo")}</h2>
            <p className="ks-hint">
              {t(
                "Open tickets block new bookings and check-in for that room.",
                "Tiketi wazi huzuia nafasi mpya na mapokezi kwa chumba hicho.",
              )}
            </p>
            <div
              className="ks-list-controls"
              aria-label={t(
                "Maintenance filters and sorting",
                "Vichujio na mpangilio wa matengenezo",
              )}
            >
              <label className="ks-list-search">
                <span>{t("Search tickets", "Tafuta tiketi")}</span>
                <input
                  type="search"
                  value={ticketQuery}
                  onChange={(event) => setTicketQuery(event.target.value)}
                  placeholder={t("Room or issue", "Chumba au tatizo")}
                />
              </label>
              <label>
                <span>{t("Status", "Hali")}</span>
                <select
                  value={ticketStatus}
                  onChange={(event) => setTicketStatus(event.target.value)}
                >
                  <option value="all">{t("All tickets", "Tiketi zote")}</option>
                  <option value="open">{t("Open", "Wazi")}</option>
                  <option value="in_progress">
                    {t("In progress", "Inaendelea")}
                  </option>
                  <option value="resolved">
                    {t("Resolved", "Imetatuliwa")}
                  </option>
                </select>
              </label>
              <label>
                <span>{t("Sort by", "Panga kwa")}</span>
                <select
                  value={ticketSort}
                  onChange={(event) => setTicketSort(event.target.value)}
                >
                  <option value="priority">
                    {t("Priority", "Kipaumbele")}
                  </option>
                  <option value="room">
                    {t("Room number", "Namba ya chumba")}
                  </option>
                  <option value="status">{t("Status", "Hali")}</option>
                </select>
              </label>
              <small className="ks-list-count">
                {visibleTickets.length} {t("shown", "zinaonekana")}
              </small>
            </div>
            {maintenance.isPending ? (
              <p>{t("Loading…", "Inapakia…")}</p>
            ) : maintenance.error ? (
              <p role="alert">{String(maintenance.error)}</p>
            ) : visibleTickets.length ? (
              visibleTickets.map((ticket) => (
                <article className="ks-ops-item" key={ticket.id}>
                  <div>
                    <strong>
                      {ticket.room_number} · {ticket.title}
                    </strong>
                    <small>
                      {ticket.priority} · {ticket.status}
                    </small>
                    {ticket.notes && <p>{ticket.notes}</p>}
                  </div>
                  <button
                    className="ks-quiet-action"
                    onClick={() => onWorkOrder?.(ticket.id)}
                  >
                    {t("Open work order", "Fungua kazi")}{" "}
                    <span aria-hidden="true">→</span>
                  </button>
                </article>
              ))
            ) : (
              <p className="ks-empty">
                {maintenance.data?.tickets.length
                  ? t(
                      "No tickets match these filters.",
                      "Hakuna tiketi zinazolingana na vichujio hivi.",
                    )
                  : t(
                      "No maintenance tickets.",
                      "Hakuna tiketi za matengenezo.",
                    )}
              </p>
            )}
          </section>
          {canManage && (
            <section className="ks-panel">
              <h2>{t("Open a ticket", "Fungua tiketi")}</h2>
              <form
                className="ks-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  run(
                    `${base}/maintenance`,
                    {
                      room_id: ticketRoom,
                      title: ticketTitle,
                      notes: ticketNotes,
                      priority: ticketPriority,
                    },
                    (result) => {
                      const created = result.ticket as
                        { id: string } | undefined;
                      if (created) onWorkOrder?.(created.id);
                      setTicketTitle("");
                      setTicketNotes("");
                    },
                  );
                }}
              >
                <label>
                  {t("Room", "Chumba")}
                  <select
                    required
                    value={ticketRoom}
                    onChange={(e) => setTicketRoom(e.target.value)}
                  >
                    <option value="">
                      {t("Choose room", "Chagua chumba")}
                    </option>
                    {rooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.number} · {room.room_type}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Issue", "Tatizo")}
                  <input
                    required
                    minLength={3}
                    maxLength={120}
                    value={ticketTitle}
                    onChange={(e) => setTicketTitle(e.target.value)}
                  />
                </label>
                <label>
                  {t("Priority", "Kipaumbele")}
                  <select
                    value={ticketPriority}
                    onChange={(e) => setTicketPriority(e.target.value)}
                  >
                    <option value="low">{t("Low", "Chini")}</option>
                    <option value="normal">{t("Normal", "Kawaida")}</option>
                    <option value="urgent">{t("Urgent", "Haraka")}</option>
                  </select>
                </label>
                <label>
                  {t("Notes", "Maelezo")}
                  <textarea
                    maxLength={1000}
                    value={ticketNotes}
                    onChange={(e) => setTicketNotes(e.target.value)}
                  />
                </label>
                <button className="ks-button" disabled={action.isPending}>
                  {t("Open ticket", "Fungua tiketi")}
                </button>
              </form>
            </section>
          )}
        </div>
      )}

      {section === "inquiries" && canDesk && (
        <section className="ks-panel">
          <h2>
            {t("Direct booking requests", "Maombi ya nafasi za moja kwa moja")}
          </h2>
          <p className="ks-hint">
            {t(
              "Requests do not hold a room. Confirmation rechecks rate and availability.",
              "Maombi hayazuii chumba. Uthibitisho hukagua tena bei na upatikanaji.",
            )}
          </p>
          <div
            className="ks-list-controls"
            aria-label={t(
              "Booking request filters and sorting",
              "Vichujio na mpangilio wa maombi ya nafasi",
            )}
          >
            <label className="ks-list-search">
              <span>{t("Search requests", "Tafuta maombi")}</span>
              <input
                type="search"
                value={inquiryQuery}
                onChange={(event) => setInquiryQuery(event.target.value)}
                placeholder={t(
                  "Guest, room, or email",
                  "Mgeni, chumba au barua pepe",
                )}
              />
            </label>
            <label>
              <span>{t("Status", "Hali")}</span>
              <select
                value={inquiryStatus}
                onChange={(event) => setInquiryStatus(event.target.value)}
              >
                <option value="all">{t("All requests", "Maombi yote")}</option>
                <option value="new">{t("New", "Mapya")}</option>
                <option value="confirmed">
                  {t("Confirmed", "Yamethibitishwa")}
                </option>
                <option value="declined">
                  {t("Declined", "Yamekataliwa")}
                </option>
              </select>
            </label>
            <label>
              <span>{t("Sort by", "Panga kwa")}</span>
              <select
                value={inquirySort}
                onChange={(event) => setInquirySort(event.target.value)}
              >
                <option value="arrival">
                  {t("Arrival date", "Tarehe ya kuwasili")}
                </option>
                <option value="guest">
                  {t("Guest name", "Jina la mgeni")}
                </option>
                <option value="amount">
                  {t("Highest amount", "Kiasi kikubwa")}
                </option>
              </select>
            </label>
            <small className="ks-list-count">
              {visibleInquiries.length} {t("shown", "zinaonekana")}
            </small>
          </div>
          {inquiries.isPending ? (
            <p>{t("Loading…", "Inapakia…")}</p>
          ) : inquiries.error ? (
            <p role="alert">{String(inquiries.error)}</p>
          ) : visibleInquiries.length ? (
            visibleInquiries.map((item) => (
              <article className="ks-ops-item" key={item.id}>
                <div>
                  <strong>
                    {item.guest_name} · {item.room_number}
                  </strong>
                  <small>
                    {formatDate(item.arrival)} – {formatDate(item.departure)} ·{" "}
                    {money(item.quoted_total_tzs)} · {item.status}
                  </small>
                  <p>{item.guest_email}</p>
                </div>
                {item.status === "new" && (
                  <div className="ks-ops-actions">
                    <button
                      disabled={action.isPending}
                      onClick={() =>
                        run(`${base}/inquiries/${item.id}/confirm`)
                      }
                    >
                      {t("Confirm stay", "Thibitisha ukaaji")}
                    </button>
                    <button
                      disabled={action.isPending}
                      onClick={() =>
                        run(`${base}/inquiries/${item.id}/decline`)
                      }
                    >
                      {t("Decline", "Kataa")}
                    </button>
                  </div>
                )}
              </article>
            ))
          ) : (
            <p className="ks-empty">
              {inquiries.data?.inquiries.length
                ? t(
                    "No requests match these filters.",
                    "Hakuna maombi yanayolingana na vichujio hivi.",
                  )
                : t(
                    "No direct requests yet.",
                    "Hakuna maombi ya moja kwa moja bado.",
                  )}
            </p>
          )}
        </section>
      )}

      {section === "ota" && canManage && (
        <div className="ks-ops-grid">
          <section className="ks-panel">
            <h2>{t("Import OTA reservations", "Ingiza nafasi za OTA")}</h2>
            <p className="ks-hint">
              {t(
                "Paste a normalized CSV export. Review room numbers, dates, and rates first. This is a manual import, not channel sync.",
                "Bandika CSV iliyoandaliwa. Kagua namba za vyumba, tarehe na bei kwanza. Huu ni uingizaji wa mkono, si muunganisho wa moja kwa moja.",
              )}
            </p>
            <div className="ks-code-hint">
              source,external_id,room_number,guest_name,guest_email,arrival,departure,adults,nightly_rate_tzs,guest_locale
            </div>
            <label className="ks-form">
              {t("CSV rows (up to 25)", "Mistari ya CSV (hadi 25)")}
              <textarea
                rows={9}
                value={otaCsv}
                onChange={(e) => {
                  setOtaCsv(e.target.value);
                  setOtaPreview([]);
                }}
              />
            </label>
            <div className="ks-ops-actions">
              <button
                type="button"
                disabled={action.isPending || !otaCsv.trim()}
                onClick={reviewOta}
              >
                {t("Review CSV", "Kagua CSV")}
              </button>
              {otaPreview.length > 0 && (
                <button
                  className="ks-button"
                  type="button"
                  disabled={action.isPending}
                  onClick={() => saveCsv("ota")}
                >
                  {t(
                    `Import ${otaPreview.length} reviewed rows`,
                    `Ingiza mistari ${otaPreview.length} iliyokaguliwa`,
                  )}
                </button>
              )}
            </div>
            {otaPreview.length > 0 && (
              <div
                className="ks-ota-preview"
                role="region"
                aria-label={t("Rows to import", "Mistari ya kuingiza")}
              >
                {otaPreview.map((row, index) => (
                  <div
                    className="ks-ops-item"
                    key={`${row.external_id}-${index}`}
                  >
                    <strong>
                      {row.external_id} · {row.guest_name}
                    </strong>
                    <small>
                      {row.room_number} · {row.arrival} – {row.departure} · TZS{" "}
                      {row.nightly_rate_tzs}
                    </small>
                  </div>
                ))}
              </div>
            )}
            {otaResults.map((row, index) => (
              <div className="ks-ops-item" key={`${row.external_id}-${index}`}>
                <strong>{row.external_id}</strong>
                <small>
                  {row.status}
                  {row.reason ? ` · ${row.reason}` : ""}
                </small>
              </div>
            ))}
          </section>
          <section className="ks-panel">
            <h2>{t("Recent imports", "Uingizaji wa hivi karibuni")}</h2>
            {imports.isPending ? (
              <p>{t("Loading…", "Inapakia…")}</p>
            ) : imports.data?.imports.length ? (
              imports.data.imports.map((item) => (
                <div className="ks-ops-item" key={item.id}>
                  <strong>
                    {item.external_id} · {item.guest_name}
                  </strong>
                  <small>{item.source}</small>
                </div>
              ))
            ) : (
              <p className="ks-empty">
                {t("No OTA imports yet.", "Hakuna uingizaji wa OTA bado.")}
              </p>
            )}
          </section>
        </div>
      )}

      {section === "reconciliation" && canFinance && (
        <div className="ks-ops-grid">
          <section className="ks-panel">
            <h2>{t("Match a settlement", "Linganisha taarifa ya malipo")}</h2>
            <p className="ks-hint">
              {t(
                "Positive amounts match received payments; negative amounts match refunds. Currency, reference, method and original amount must match. A matched line keeps the payment's booked TZS equivalent.",
                "Kiasi chanya kinalingana na malipo; hasi na marejesho. Sarafu, rejea, njia na kiasi cha awali lazima vilingane. Mstari unaofanana huhifadhi TZS iliyoandikwa kwenye malipo.",
              )}
            </p>
            <div className="ks-code-hint">
              TZS: reference,method,amount_tzs
              <br />
              USD/GBP: reference,method,currency,amount,tzs_per_unit
            </div>
            <div className="ks-form">
              <label>
                {t("Provider / statement", "Mtoa huduma / taarifa")}
                <input
                  value={settlementProvider}
                  onChange={(e) => setSettlementProvider(e.target.value)}
                />
              </label>
              <label>
                {t("CSV lines (up to 100)", "Mistari ya CSV (hadi 100)")}
                <textarea
                  rows={8}
                  value={settlementCsv}
                  onChange={(e) => setSettlementCsv(e.target.value)}
                />
              </label>
              <button
                className="ks-button"
                disabled={
                  action.isPending ||
                  !settlementCsv.trim() ||
                  settlementProvider.trim().length < 2
                }
                onClick={() => saveCsv("settlement")}
              >
                {t("Reconcile statement", "Linganisha taarifa")}
              </button>
            </div>
          </section>
          <section className="ks-panel">
            <h2>{t("Recent batches", "Makundi ya hivi karibuni")}</h2>
            {reconciliation.isPending ? (
              <p>{t("Loading…", "Inapakia…")}</p>
            ) : reconciliation.data?.batches.length ? (
              reconciliation.data.batches.map((item) => (
                <div className="ks-ops-item" key={item.id}>
                  <div>
                    <strong>{item.provider}</strong>
                    <small>
                      {item.matched}/{item.lines} {t("matched", "zimefanana")} ·{" "}
                      {item.exceptions} {t("exceptions", "tofauti")}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="ks-batch-view"
                    aria-expanded={selectedBatchId === item.id}
                    onClick={() =>
                      setSelectedBatchId(
                        selectedBatchId === item.id ? "" : item.id,
                      )
                    }
                  >
                    {selectedBatchId === item.id
                      ? t("Hide lines", "Ficha mistari")
                      : t("View lines", "Angalia mistari")}
                  </button>
                </div>
              ))
            ) : (
              <p className="ks-empty">
                {t(
                  "No settlement batches yet.",
                  "Hakuna makundi ya malipo bado.",
                )}
              </p>
            )}
            {selectedBatchId && (
              <div className="ks-batch-detail">
                <h3>{t("Statement lines", "Mistari ya taarifa")}</h3>
                {batchDetail.isPending ? (
                  <p>{t("Loading…", "Inapakia…")}</p>
                ) : batchDetail.error ? (
                  <p role="alert">{String(batchDetail.error)}</p>
                ) : (
                  batchDetail.data?.lines.map((line) => (
                    <div className="ks-ops-item" key={line.id}>
                      <div>
                        <strong>{line.external_reference}</strong>
                        <small>
                          {line.payment_method} ·{" "}
                          {line.settlement_currency ?? "TZS"}{" "}
                          {formatCurrencyAmount(
                            line.original_amount ?? line.amount_tzs,
                            line.settlement_currency ?? "TZS",
                            locale,
                          )}
                          {" · "}
                          {t("Booked", "Imeandikwa")} TZS{" "}
                          {Number(line.amount_tzs).toLocaleString(
                            locale === "sw" ? "sw-TZ" : "en-TZ",
                          )}
                        </small>
                      </div>
                      <span className={`ks-match ks-match-${line.result}`}>
                        {
                          {
                            matched: t("Matched", "Imefanana"),
                            unmatched: t("Unmatched", "Haijafanana"),
                            ambiguous: t("Ambiguous", "Si bayana"),
                            already_matched: t(
                              "Already matched",
                              "Tayari imefanana",
                            ),
                          }[line.result]
                        }
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {section === "reports" && canFinance && (
        <div className="ks-ops-grid">
          <section className="ks-panel">
            <h2>{t("Operations report", "Ripoti ya uendeshaji")}</h2>
            <div className="ks-form-pair ks-report-range">
              <label>
                {t("From", "Kuanzia")}
                <input
                  type="date"
                  value={reportFrom}
                  onChange={(e) => setReportFrom(e.target.value)}
                />
              </label>
              <label>
                {t("To (exclusive)", "Hadi (haijumuishwi)")}
                <input
                  type="date"
                  value={reportTo}
                  onChange={(e) => setReportTo(e.target.value)}
                />
              </label>
            </div>
            {report.isPending ? (
              <p>{t("Loading…", "Inapakia…")}</p>
            ) : report.error ? (
              <p role="alert">{String(report.error)}</p>
            ) : (
              report.data && (
                <>
                  <div className="ks-report-metrics">
                    <div>
                      <small>
                        {t("Booked room nights", "Usiku wa vyumba uliowekwa")}
                      </small>
                      <strong>{report.data.report.room_nights}</strong>
                    </div>
                    <div>
                      <small>{t("Occupancy", "Ujazo")}</small>
                      <strong>
                        {report.data.report.room_capacity_nights
                          ? Math.round(
                              (100 * report.data.report.room_nights) /
                                report.data.report.room_capacity_nights,
                            )
                          : 0}
                        %
                      </strong>
                    </div>
                    <div>
                      <small>
                        {t("Booked room revenue", "Mapato ya vyumba")}
                      </small>
                      <strong>
                        {money(report.data.report.booked_room_revenue_tzs)}
                      </strong>
                    </div>
                    <div>
                      <small>{t("Open balance", "Salio wazi")}</small>
                      <strong>
                        {money(report.data.report.open_balance_tzs)}
                      </strong>
                    </div>
                  </div>
                  <p className="ks-hint">
                    {t(
                      "Room revenue follows stay dates; payments and refunds follow posting dates. Tax is not calculated.",
                      "Mapato ya vyumba yanafuata tarehe za ukaaji; malipo na marejesho yanafuata tarehe za kurekodi. Kodi haijahesabiwa.",
                    )}
                  </p>
                </>
              )
            )}
          </section>
          <section className="ks-panel">
            <h2>
              {t(
                "Payments & accounting export",
                "Malipo na taarifa za uhasibu",
              )}
            </h2>
            {report.data?.report.payment_totals.map((row) => (
              <div className="ks-ops-item" key={row.kind}>
                <strong>
                  {row.kind === "payment"
                    ? t("Payments received", "Malipo yaliyopokelewa")
                    : t("Refunds processed", "Marejesho yaliyofanyika")}
                </strong>
                <small>{money(row.total_tzs)}</small>
              </div>
            ))}
            {!!report.data?.report.payment_currency_totals?.length && (
              <>
                <h3>
                  {t(
                    "Original payment currencies",
                    "Sarafu za awali za malipo",
                  )}
                </h3>
                {report.data.report.payment_currency_totals.map((row) => (
                  <div
                    className="ks-ops-item"
                    key={`${row.kind}-${row.settlement_currency}`}
                  >
                    <strong>
                      {row.kind === "payment"
                        ? t("Received", "Imepokelewa")
                        : t("Refunded", "Imerejeshwa")}{" "}
                      · {row.settlement_currency}
                    </strong>
                    <small>
                      {formatCurrencyAmount(
                        row.original_amount,
                        row.settlement_currency,
                        locale,
                      )}
                    </small>
                  </div>
                ))}
              </>
            )}
            <button
              className="ks-button"
              type="button"
              disabled={reportFrom >= reportTo}
              onClick={() => void exportFiscal()}
            >
              {t("Download accounting CSV (TZS)", "Pakua CSV ya uhasibu (TZS)")}
            </button>
            <p className="ks-hint">
              {t(
                "This export and commercial documents are not fiscal receipts or tax invoices.",
                "Taarifa hii na nyaraka za biashara si risiti za fiskali wala ankara za kodi.",
              )}
            </p>
            <h3>{t("Arrivals by source", "Waliowasili kwa chanzo")}</h3>
            {report.data?.report.arrivals_by_source.map((row) => (
              <div className="ks-ops-item" key={row.source}>
                <strong>{row.source}</strong>
                <small>{row.count}</small>
              </div>
            ))}
          </section>
        </div>
      )}

      {section === "website" && canManage && (
        <div className="ks-ops-grid">
          <section className="ks-panel">
            <h2>{t("Hotel website content", "Maudhui ya tovuti ya hoteli")}</h2>
            <p className="ks-hint">
              {property.is_reference
                ? t(
                    "Explore the complete bilingual hotel website using fictional content. Search indexing is disabled.",
                    "Jaribu tovuti kamili ya lugha mbili kwa maudhui ya kubuni. Uorodheshaji wa utafutaji umezimwa.",
                  )
                : t(
                    "Prepare your bilingual hotel story, room offers and booking contact.",
                    "Andaa maelezo ya hoteli kwa lugha mbili, vyumba na mawasiliano.",
                  )}
            </p>
            <form
              className="ks-form"
              onSubmit={(event) => {
                event.preventDefault();
                run(`${base}/public-site`, shownSite, () =>
                  setSiteEdited(false),
                );
              }}
            >
              <label>
                {t("URL slug", "Jina la anuani")}
                <input
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  required
                  value={shownSite.slug}
                  onChange={(e) => updateSite("slug", e.target.value)}
                />
              </label>
              <label>
                {t("Contact email", "Barua pepe ya mawasiliano")}
                <input
                  type="email"
                  required
                  value={shownSite.contact_email}
                  onChange={(e) => updateSite("contact_email", e.target.value)}
                />
              </label>
              <label>
                {t("English tagline", "Kaulimbiu ya Kiingereza")}
                <input
                  minLength={10}
                  maxLength={160}
                  required
                  value={shownSite.tagline_en}
                  onChange={(e) => updateSite("tagline_en", e.target.value)}
                />
              </label>
              <label>
                {t("Kiswahili tagline", "Kaulimbiu ya Kiswahili")}
                <input
                  minLength={10}
                  maxLength={160}
                  required
                  value={shownSite.tagline_sw}
                  onChange={(e) => updateSite("tagline_sw", e.target.value)}
                />
              </label>
              <label>
                {t("English description", "Maelezo ya Kiingereza")}
                <textarea
                  minLength={20}
                  maxLength={2000}
                  required
                  value={shownSite.description_en}
                  onChange={(e) => updateSite("description_en", e.target.value)}
                />
              </label>
              <label>
                {t("Kiswahili description", "Maelezo ya Kiswahili")}
                <textarea
                  minLength={20}
                  maxLength={2000}
                  required
                  value={shownSite.description_sw}
                  onChange={(e) => updateSite("description_sw", e.target.value)}
                />
              </label>
              <button className="ks-button" disabled={action.isPending}>
                {property.is_reference
                  ? t("Save website content", "Hifadhi maudhui ya tovuti")
                  : t("Save site draft", "Hifadhi rasimu ya tovuti")}
              </button>
            </form>
          </section>
          <section className="ks-panel">
            <h2>{t("Publication status", "Hali ya uchapishaji")}</h2>
            {site.data?.site?.preview_url && (
              <a
                className="ks-button ks-preview-link"
                href={`${site.data.site.preview_url}/${locale}`}
                target="_blank"
                rel="noreferrer"
              >
                {t("Open hotel website", "Fungua tovuti ya hoteli")} ↗
              </a>
            )}
            <div className="ks-ops-item">
              <strong>
                {site.data?.site?.slug ||
                  t("Draft not started", "Rasimu haijaanza")}
              </strong>
              <small>
                {site.data?.site?.published
                  ? t("Published", "Imechapishwa")
                  : t("Private draft", "Rasimu binafsi")}
              </small>
            </div>
            <p className="ks-hint">
              {property.is_reference
                ? t(
                    "This is a reference hotel. Guests and payments are fictional; the preview cannot sell real accommodation.",
                    "Hii ni hoteli ya mfano. Wageni na malipo ni vya kubuni; hakuna malazi halisi yanayouzwa.",
                  )
                : t(
                    "Search indexing and booking requests remain disabled until publication is approved.",
                    "Uorodheshaji na maombi ya nafasi vimezimwa hadi uchapishaji uidhinishwe.",
                  )}
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

function RateCard({
  plan,
  money,
  canManage,
  t,
  busy,
  save,
}: {
  plan: RatePlan;
  money: (value: string | number) => string;
  canManage: boolean;
  busy: boolean;
  t: (en: string, sw: string) => string;
  save: (body: unknown) => void;
}) {
  const [rate, setRate] = useState(String(plan.nightly_rate_tzs));
  const [publicVisible, setPublicVisible] = useState(plan.public_visible);
  return (
    <div className="ks-ops-item">
      <div>
        <strong>
          {plan.name} · {plan.room_type}
        </strong>
        <small>
          {money(plan.nightly_rate_tzs)} / {t("night", "usiku")} ·{" "}
          {t("minimum", "angalau")} {plan.min_nights} ·{" "}
          {plan.active ? t("active", "inatumika") : t("inactive", "imesimama")}
        </small>
      </div>
      {canManage && (
        <div className="ks-rate-edit">
          <label className="ks-rate-input">
            <span>{t("Nightly rate (TZS)", "Bei ya usiku (TZS)")}</span>
            <input
              type="number"
              min="1"
              aria-label={t(
                `Nightly rate (TZS) for ${plan.name}`,
                `Bei ya usiku (TZS) kwa ${plan.name}`,
              )}
              value={rate}
              onChange={(event) => setRate(event.target.value)}
            />
          </label>
          <label className="ks-check">
            <input
              type="checkbox"
              checked={publicVisible}
              onChange={(event) => setPublicVisible(event.target.checked)}
            />
            {t("Public", "Umma")}
          </label>
          <button
            disabled={
              busy || !Number.isSafeInteger(Number(rate)) || Number(rate) <= 0
            }
            onClick={() =>
              save({
                nightly_rate_tzs: Number(rate),
                public_visible: publicVisible,
              })
            }
          >
            {t("Update", "Sasisha")}
          </button>
          <button
            disabled={busy}
            onClick={() => save({ active: !plan.active })}
          >
            {plan.active ? t("Pause", "Simamisha") : t("Activate", "Washa")}
          </button>
        </div>
      )}
    </div>
  );
}
