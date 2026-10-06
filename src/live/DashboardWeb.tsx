import { useState } from "react";
import { useDisplayMoney } from "./DisplayCurrency";
import { useAuth } from "@clerk/expo";
import { useQuery } from "@tanstack/react-query";
import { api, type Property, type Room, type Reservation } from "./api";
import { WorkspaceIcon as Icon, type IconName } from "./WorkspaceIcon";

export type TeamMember = {
  id: string;
  name: string;
  role: string;
  specialty: string;
  capacity: number;
  open_jobs: number;
  has_login?: boolean;
};
export type WorkTicket = {
  id: string;
  room_number: string;
  room_type?: string;
  title: string;
  notes: string;
  priority: string;
  status: string;
  assignee_name: string | null;
  assigned_to: string | null;
  due_at: string | null;
  opened_at: string;
  estimate_tzs: string;
  approved_tzs: string;
  requested_extra_tzs: string;
  extra_reason: string;
  checklist: { label: string; done: boolean }[];
};
export type Workspace = {
  day: string;
  days: number;
  is_reference: boolean;
  profile: {
    location?: string;
    booking_email?: string;
    check_in?: string;
    check_out?: string;
  };
  rooms: (Room & { occupied: boolean })[];
  daily: { day: string; sold: number; revenue_tzs: string | null }[];
  tickets: WorkTicket[];
  team: TeamMember[];
  activity: {
    id: string;
    action: string;
    entity_type: string;
    created_at: string;
  }[];
  inquiry_count: number;
  cash: { collected_tzs: string; refunded_tzs: string } | null;
  sources: { source: string; count: number }[];
};
export type OperationSection =
  | "channels"
  | "rates"
  | "maintenance"
  | "inquiries"
  | "ota"
  | "reconciliation"
  | "reports"
  | "website";
export function DashboardWeb({
  base,
  property,
  rooms,
  stays,
  locale,
  onPage,
  onOperation,
  onStay,
  onWorkOrder,
  onNewReservation,
}: {
  base: string;
  property: Property;
  rooms: Room[];
  stays: Reservation[];
  locale: "en" | "sw";
  onPage: (page: "reservations" | "rooms" | "finance") => void;
  onOperation: (section: OperationSection) => void;
  onStay: (id: string) => void;
  onWorkOrder: (id: string) => void;
  onNewReservation: () => void;
}) {
  const { getToken } = useAuth();
  const [days, setDays] = useState(14);
  const [hover, setHover] = useState<number | null>(null);
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["workspace", property.id, days],
    queryFn: () =>
      api<{ workspace: Workspace }>(getToken, `${base}/workspace?days=${days}`),
    refetchInterval: 30000,
  });
  const w = data?.workspace;
  const t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const compact = (n: number) =>
    new Intl.NumberFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(n);
  const money = useDisplayMoney(locale, true);
  const date = (value: string) =>
    new Intl.DateTimeFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(value.slice(0, 10) + "T12:00:00Z"));
  const day =
    w?.day ??
    new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Africa/Dar_es_Salaam",
    }).format(new Date());
  const arrivals = stays.filter(
    (s) => s.arrival.slice(0, 10) === day && s.status === "reserved",
  );
  const departures = stays.filter(
    (s) => s.departure.slice(0, 10) === day && s.status === "inhouse",
  );
  const categories = [
    {
      key: "occupied",
      label: t("Occupied", "Vimekaliwa"),
      count: 0,
      color: "var(--ks-accent)",
    },
    {
      key: "ready",
      label: t("Ready to welcome", "Tayari kwa wageni"),
      count: 0,
      color: "var(--ks-sage)",
    },
    {
      key: "dirty",
      label: t("Needs cleaning", "Vinahitaji usafi"),
      count: 0,
      color: "var(--ks-stone)",
    },
    {
      key: "inspect",
      label: t("Awaiting inspection", "Vinasubiri ukaguzi"),
      count: 0,
      color: "var(--ks-amber)",
    },
    {
      key: "blocked",
      label: t("Out of service", "Vimezuiwa"),
      count: 0,
      color: "var(--ks-danger)",
    },
  ];
  for (const room of w?.rooms ?? []) {
    const key = room.occupied
      ? "occupied"
      : room.blocked_reason || room.maintenance_open
        ? "blocked"
        : room.housekeeping_status;
    const cat = categories.find((c) => c.key === key);
    if (cat) cat.count++;
  }
  const ready = categories[1].count,
    totalRooms = rooms.length,
    occupancy = totalRooms
      ? Math.round((categories[0].count / totalRooms) * 100)
      : 0;
  const revenue = (w?.daily ?? []).reduce(
    (sum, r) => sum + Number(r.revenue_tzs ?? 0),
    0,
  );
  const tickets = w?.tickets.filter((v) => v.status !== "resolved") ?? [];
  const needsCleaning = rooms.filter(
    (r) => r.housekeeping_status !== "ready" && !r.maintenance_open,
  );
  const sourceNames: Record<string, string> = {
    direct: t("Direct", "Moja kwa moja"),
    booking_com: "Booking.com",
    walk_in: t("Walk-in", "Bila nafasi"),
    other: t("Other", "Nyingine"),
  };
  const selected = w?.daily[hover ?? Math.max(0, (w?.daily.length ?? 1) - 1)];
  const chartMax =
    Math.max(
      1,
      ...(w?.daily ?? []).map((r) => Number(r.revenue_tzs ?? r.sold)),
    ) * 1.2;
  const chartPoints = (w?.daily ?? []).map((r, i) => ({
    x: 45 + (i * 590) / Math.max(1, (w?.daily.length ?? 1) - 1),
    y: 185 - (Number(r.revenue_tzs ?? r.sold) / chartMax) * 145,
    r,
  }));
  const plot = chartPoints.map((p) => `${p.x},${p.y}`).join(" ");
  const canGuests = ["owner", "manager", "front_desk", "finance"].includes(
    property.role,
  );
  const canFinance = ["owner", "manager", "finance"].includes(property.role);
  const metric = (
    icon: IconName,
    label: string,
    value: string,
    note: string,
    action: () => void,
  ) => (
    <button className="ks-stat" onClick={action}>
      <span className="ks-stat-label">
        <Icon name={icon} size={15} />
        {label}
        <span className="ks-stat-link">
          <Icon name="arrow" size={14} />
        </span>
      </span>
      <strong>{value}</strong>
      <small>{note}</small>
    </button>
  );
  const head = (icon: IconName, title: string, action?: () => void) => (
    <div className="ks-card-heading">
      <span>
        <Icon name={icon} size={15} />
        {title}
      </span>
      {action && (
        <button
          className="ks-icon-button"
          aria-label={`${t("Open", "Fungua")} ${title}`}
          onClick={action}
        >
          <Icon name="arrow" size={15} />
        </button>
      )}
    </div>
  );
  if (error)
    return (
      <div className="ks-panel ks-error">
        <h2>{t("The overview could not load.", "Muhtasari haukupatikana.")}</h2>
        <p>{String(error)}</p>
        <button className="ks-button" onClick={() => void refetch()}>
          {t("Try again", "Jaribu tena")}
        </button>
      </div>
    );
  return (
    <div className="ks-dashboard">
      <div className="ks-dashboard-heading">
        <div>
          <div className="ks-eyebrow">
            {t("YOUR DAILY PERSPECTIVE", "MUHTASARI WAKO WA KILA SIKU")}
          </div>
          <h1>
            {t(
              "A little clarity. A better stay.",
              "Utulivu wa kazi. Ukaaji bora.",
            )}
          </h1>
          <p>
            {property.name} <span>·</span> {date(day)} <span>·</span>{" "}
            {t("All times EAT", "Saa za Afrika Mashariki")}
          </p>
        </div>
        {["owner", "manager", "front_desk"].includes(property.role) && (
          <button className="ks-button" onClick={onNewReservation}>
            <Icon name="plus" size={16} />
            {t("New reservation", "Nafasi mpya")}
          </button>
        )}
      </div>
      {isPending ? (
        <div
          className="ks-dashboard-skeleton"
          role="status"
          aria-label={t("Loading overview", "Inapakia muhtasari")}
        >
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} />
          ))}
        </div>
      ) : (
        <>
          <div className="ks-stats-row">
            {metric(
              "rooms",
              t("Occupancy now", "Vyumba vilivyokaliwa"),
              `${occupancy}%`,
              `${categories[0].count} ${t("of", "kati ya")} ${totalRooms} ${t("rooms occupied", "vyumba vimekaliwa")}`,
              () => onPage("rooms"),
            )}
            {metric(
              "calendar",
              t("Arriving today", "Wanaowasili leo"),
              String(arrivals.length),
              `${departures.length} ${t("departures to prepare", "wanaoondoka leo")}`,
              () => onPage("reservations"),
            )}
            {canFinance
              ? metric(
                  "wallet",
                  t("Room revenue", "Mapato ya vyumba"),
                  money(revenue),
                  `${t("Last", "Siku")} ${days} ${t("days · room nights", "zilizopita · usiku wa vyumba")}`,
                  () => onOperation("reports"),
                )
              : metric(
                  "rooms",
                  t("Rooms ready", "Vyumba tayari"),
                  String(ready),
                  t("Available for the next arrival", "Tayari kwa mgeni ajaye"),
                  () => onPage("rooms"),
                )}
            {metric(
              "inbox",
              t("Needs attention", "Vinahitaji umakini"),
              String(tickets.length + (w?.inquiry_count ?? 0)),
              `${tickets.length} ${t("repairs", "matengenezo")} · ${w?.inquiry_count ?? 0} ${t("booking requests", "maombi ya nafasi")}`,
              () => onOperation("maintenance"),
            )}
          </div>
          <div className="ks-overview-grid">
            <section className="ks-panel ks-readiness-card">
              {head("rooms", t("Room status", "Hali ya vyumba"), () =>
                onPage("rooms"),
              )}
              <div className="ks-gauge">
                <svg
                  viewBox="0 0 300 180"
                  role="img"
                  aria-label={`${ready} ${t("rooms ready out of", "vyumba tayari kati ya")} ${totalRooms}`}
                >
                  {Array.from({ length: 44 }, (_, i) => {
                    const a = Math.PI + (i / 43) * Math.PI;
                    const threshold = (i / 44) * Math.max(totalRooms, 1);
                    let cumulative = 0;
                    const category = categories.find((c) => {
                      cumulative += c.count;
                      return threshold < cumulative;
                    });
                    return (
                      <line
                        key={i}
                        x1={150 + 100 * Math.cos(a)}
                        y1={135 + 100 * Math.sin(a)}
                        x2={150 + 120 * Math.cos(a)}
                        y2={135 + 120 * Math.sin(a)}
                        stroke={category?.color ?? "var(--ks-line)"}
                        strokeWidth="7"
                        strokeLinecap="round"
                      />
                    );
                  })}
                  <text
                    x="150"
                    y="117"
                    textAnchor="middle"
                    className="ks-gauge-number"
                  >
                    {ready}
                  </text>
                  <text
                    x="150"
                    y="142"
                    textAnchor="middle"
                    className="ks-gauge-caption"
                  >
                    {t("rooms ready", "vyumba tayari")}
                  </text>
                </svg>
              </div>
              <div className="ks-room-legend">
                {categories.map((c) => (
                  <button key={c.key} onClick={() => onPage("rooms")}>
                    <i style={{ background: c.color }} />
                    <span>{c.label}</span>
                    <strong>{c.count}</strong>
                    <small>
                      {totalRooms
                        ? Math.round((c.count / totalRooms) * 100)
                        : 0}
                      %
                    </small>
                  </button>
                ))}
              </div>
            </section>
            <section className="ks-panel ks-trend-card">
              <div className="ks-trend-heading">
                {head(
                  "chart",
                  canFinance
                    ? t("Room revenue trend", "Mwenendo wa mapato")
                    : t("Room-night activity", "Usiku wa vyumba"),
                )}
                <label className="ks-range">
                  <span className="ks-sr-only">
                    {t("Chart period", "Kipindi cha chati")}
                  </span>
                  <select
                    value={days}
                    onChange={(e) => {
                      setDays(Number(e.target.value));
                      setHover(null);
                    }}
                  >
                    {[7, 14, 28].map((d) => (
                      <option key={d} value={d}>
                        {t("Last", "Siku")} {d} {t("days", "zilizopita")}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="ks-trend-value">
                <strong>
                  {canFinance
                    ? money(revenue)
                    : w?.daily.reduce((sum, r) => sum + r.sold, 0)}
                </strong>
                <span>
                  {canFinance
                    ? t(
                        "Booked room-night revenue",
                        "Mapato ya usiku uliohifadhiwa",
                      )
                    : t("Room nights", "Usiku wa vyumba")}
                </span>
              </div>
              <div className="ks-chart">
                <svg
                  viewBox="0 0 660 225"
                  role="img"
                  aria-label={t(
                    "Daily room revenue chart",
                    "Chati ya mapato ya kila siku",
                  )}
                >
                  {[0, 1, 2, 3].map((i) => (
                    <g key={i}>
                      <line
                        x1="45"
                        x2="635"
                        y1={185 - i * 48}
                        y2={185 - i * 48}
                        className="ks-chart-grid"
                      />
                      <text
                        x="33"
                        y={189 - i * 48}
                        textAnchor="end"
                        className="ks-chart-axis"
                      >
                        {canFinance
                          ? money((chartMax * i) / 3)
                          : compact((chartMax * i) / 3)}
                      </text>
                    </g>
                  ))}
                  {chartPoints.length > 1 && (
                    <>
                      <polygon
                        points={`45,185 ${plot} 635,185`}
                        className="ks-chart-area"
                      />
                      <polyline points={plot} className="ks-chart-line" />
                    </>
                  )}
                  {chartPoints.map((p, i) => (
                    <g key={p.r.day}>
                      {i === (hover ?? chartPoints.length - 1) && (
                        <line
                          x1={p.x}
                          x2={p.x}
                          y1="25"
                          y2="185"
                          className="ks-chart-guide"
                        />
                      )}
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={i === (hover ?? chartPoints.length - 1) ? 5 : 3}
                        className="ks-chart-point"
                        tabIndex={0}
                        role="button"
                        aria-label={`${date(p.r.day)}: ${canFinance ? money(Number(p.r.revenue_tzs)) : p.r.sold}`}
                        onFocus={() => setHover(i)}
                        onMouseEnter={() => setHover(i)}
                        onClick={() => setHover(i)}
                      />
                      {(i === 0 ||
                        i === Math.floor(chartPoints.length / 2) ||
                        i === chartPoints.length - 1) && (
                        <text
                          x={p.x}
                          y="215"
                          textAnchor="middle"
                          className="ks-chart-axis"
                        >
                          {date(p.r.day)}
                        </text>
                      )}
                    </g>
                  ))}
                </svg>
                {selected && (
                  <div className="ks-chart-reading">
                    <span>{date(selected.day)}</span>
                    <strong>
                      {canFinance
                        ? money(Number(selected.revenue_tzs))
                        : selected.sold}
                    </strong>
                    <span>
                      {selected.sold} {t("room nights", "usiku wa vyumba")}
                    </span>
                  </div>
                )}
              </div>
              <div className="ks-trend-footer">
                <span>
                  <i />
                  {t(
                    "From confirmed reservation nights",
                    "Kutokana na usiku uliohifadhiwa",
                  )}
                </span>
                {w?.cash && (
                  <span>
                    {t("Collected", "Yaliyopokelewa")}{" "}
                    <strong>{money(Number(w.cash.collected_tzs))}</strong>
                  </span>
                )}
              </div>
            </section>
          </div>
          <div className="ks-day-grid">
            <section className="ks-panel">
              {head("tools", t("Needs attention", "Vinahitaji umakini"), () =>
                onOperation("maintenance"),
              )}
              {tickets.slice(0, 2).map((ticket) => (
                <button
                  className="ks-attention-row"
                  key={ticket.id}
                  onClick={() => onWorkOrder(ticket.id)}
                >
                  <span
                    className={`ks-square-icon ${ticket.priority === "urgent" ? "is-urgent" : ""}`}
                  >
                    <Icon name="tools" size={17} />
                  </span>
                  <span>
                    <strong>{ticket.title}</strong>
                    <small>
                      {t("Room", "Chumba")} {ticket.room_number} ·{" "}
                      {ticket.assignee_name ??
                        t("Unassigned", "Haijakabidhiwa")}
                    </small>
                  </span>
                  <em
                    className={
                      ticket.priority === "urgent"
                        ? "ks-tag ks-tag-urgent"
                        : "ks-tag"
                    }
                  >
                    {Number(ticket.requested_extra_tzs) > 0
                      ? t("Approval", "Idhini")
                      : ticket.priority === "urgent"
                        ? t("Urgent", "Haraka")
                        : t("In progress", "Inaendelea")}
                  </em>
                </button>
              ))}
              {needsCleaning.slice(0, 2).map((room) => (
                <button
                  key={room.id}
                  className="ks-attention-row"
                  onClick={() => onPage("rooms")}
                >
                  <span className="ks-square-icon">
                    <Icon name="rooms" size={17} />
                  </span>
                  <span>
                    <strong>
                      {t("Prepare room", "Andaa chumba")} {room.number}
                    </strong>
                    <small>
                      {room.housekeeping_status === "inspect"
                        ? t("Final inspection", "Ukaguzi wa mwisho")
                        : t("Housekeeping handoff", "Makabidhiano ya usafi")}
                    </small>
                  </span>
                  <em className="ks-tag">{t("Room", "Chumba")}</em>
                </button>
              ))}
              {!tickets.length && !needsCleaning.length && (
                <p className="ks-small-empty">
                  {t("Everything is in good order.", "Kila kitu kiko sawa.")}
                </p>
              )}
              <button
                className="ks-card-footer-link"
                onClick={() => onOperation("maintenance")}
              >
                {t("View work orders", "Angalia kazi za matengenezo")}
                <Icon name="chevron" size={14} />
              </button>
            </section>
            <section className="ks-panel">
              {head("calendar", t("Today’s rhythm", "Ratiba ya leo"), () =>
                onPage("reservations"),
              )}
              <div className="ks-rhythm-summary">
                <strong>{arrivals.length + departures.length}</strong>
                <span>{t("guest movements", "mabadiliko ya wageni")}</span>
                <span className="ks-tag">{t("Today", "Leo")}</span>
              </div>
              <div className="ks-schedule-bars">
                {[
                  {
                    label: t("Departures", "Kuondoka"),
                    n: departures.length,
                    type: "out",
                  },
                  {
                    label: t("Rooms", "Vyumba"),
                    n: needsCleaning.length,
                    type: "clean",
                  },
                  {
                    label: t("Arrivals", "Kuwasili"),
                    n: arrivals.length,
                    type: "in",
                  },
                  {
                    label: t("Requests", "Maombi"),
                    n: w?.inquiry_count ?? 0,
                    type: "request",
                  },
                ].map((v) => (
                  <div key={v.label}>
                    <div className="ks-schedule-track">
                      <div
                        className={`ks-schedule-fill is-${v.type}`}
                        style={{
                          height: `${Math.max(14, (v.n / Math.max(1, arrivals.length, departures.length, needsCleaning.length, w?.inquiry_count ?? 0)) * 90)}%`,
                        }}
                      >
                        <span>{v.n}</span>
                      </div>
                    </div>
                    <small>{v.label}</small>
                  </div>
                ))}
              </div>
              <div className="ks-schedule-caption">
                {t(
                  "Departures · rooms · arrivals · requests",
                  "Kuondoka · vyumba · kuwasili · maombi",
                )}
              </div>
            </section>
            <section className="ks-panel">
              {head("people", t("Your property team", "Timu ya hoteli"))}
              <div className="ks-team-summary">
                <strong>{w?.team.length ?? 0}</strong>
                <span>
                  {t("people in the directory", "watu kwenye orodha")}
                </span>
              </div>
              {w?.team.slice(0, 4).map((person) => (
                <div className="ks-team-row" key={person.id}>
                  <span className="ks-avatar">
                    {person.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </span>
                  <div>
                    <strong>{person.name}</strong>
                    <small>{person.role}</small>
                  </div>
                  {person.open_jobs > 0 ? (
                    <span className="ks-tag">
                      {person.open_jobs} {t("jobs", "kazi")}
                    </span>
                  ) : (
                    <span className="ks-team-dot" />
                  )}
                </div>
              ))}
              {!w?.team.length && (
                <p className="ks-small-empty">
                  {t(
                    "No team directory has been configured.",
                    "Orodha ya timu bado haijawekwa.",
                  )}
                </p>
              )}
            </section>
          </div>
          {canGuests && (
            <section className="ks-panel ks-arrivals-panel">
              <div className="ks-arrival-heading">
                {head(
                  "calendar",
                  t("Arrivals & upcoming stays", "Kuwasili na ukaaji ujao"),
                )}
                <button
                  className="ks-text-action"
                  onClick={() => onPage("reservations")}
                >
                  {t("All reservations", "Nafasi zote")}
                  <Icon name="arrow" size={14} />
                </button>
              </div>
              <div className="ks-table-scroll">
                <table className="ks-arrivals-table">
                  <thead>
                    <tr>
                      {[
                        t("Guest", "Mgeni"),
                        t("Room", "Chumba"),
                        t("Stay", "Ukaaji"),
                        t("Source", "Chanzo"),
                        t("Balance", "Salio"),
                        "",
                      ].map((label, i) => (
                        <th key={i}>{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {stays
                      .filter((s) => s.status === "reserved")
                      .sort((a, b) => a.arrival.localeCompare(b.arrival))
                      .slice(0, 5)
                      .map((s) => (
                        <tr key={s.id}>
                          <td>
                            <button
                              className="ks-guest-link"
                              onClick={() => onStay(s.id)}
                            >
                              <span className="ks-avatar">
                                {s.guest_name
                                  .split(" ")
                                  .slice(0, 2)
                                  .map((v) => v[0])
                                  .join("")}
                              </span>
                              <span>
                                <strong>{s.guest_name}</strong>
                                <small>
                                  {s.adults} {t("guests", "wageni")}
                                </small>
                              </span>
                            </button>
                          </td>
                          <td>
                            <span className="ks-room-chip">
                              {s.room_number}
                            </span>
                          </td>
                          <td>
                            {date(s.arrival)}{" "}
                            <span className="ks-date-arrow">→</span>{" "}
                            {date(s.departure)}
                          </td>
                          <td>
                            <span className="ks-source">
                              {sourceNames[s.source] ?? s.source}
                            </span>
                          </td>
                          <td className="ks-table-money">
                            {Number(s.balance_tzs) > 0 ? (
                              money(Number(s.balance_tzs))
                            ) : (
                              <span className="ks-paid">
                                {t("Paid", "Imelipwa")}
                              </span>
                            )}
                          </td>
                          <td>
                            <button
                              className="ks-icon-button"
                              onClick={() => onStay(s.id)}
                              aria-label={`${t("Open stay for", "Fungua ukaaji wa")} ${s.guest_name}`}
                            >
                              <Icon name="chevron" size={16} />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {!stays.some((s) => s.status === "reserved") && (
                  <p className="ks-small-empty">
                    {t(
                      "No upcoming stays yet. Create your first reservation.",
                      "Hakuna ukaaji ujao. Tengeneza nafasi yako ya kwanza.",
                    )}
                  </p>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
