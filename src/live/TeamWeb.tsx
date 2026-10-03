import { useEffect, useState } from "react";
import { useAuth } from "@clerk/expo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Property } from "./api";
import { type TeamMember, type WorkTicket } from "./DashboardWeb";
import { WorkspaceIcon as Icon, type IconName } from "./WorkspaceIcon";
import { WorkspaceDialog } from "./WorkspaceDialog";

type Locale = "en" | "sw";
export type Tasks = { tasks: WorkTicket[]; open_count: number };
function Summary({
  items,
  unavailable = false,
}: {
  items: { label: string; value: number; icon: IconName }[];
  unavailable?: boolean;
}) {
  return (
    <div className="ks-people-summary">
      {items.map((v) => (
        <div key={v.label}>
          <span>
            <Icon name={v.icon} size={16} />
            {v.label}
          </span>
          <strong>{unavailable ? "—" : v.value.toLocaleString()}</strong>
        </div>
      ))}
    </div>
  );
}
function Loading({ label }: { label: string }) {
  return (
    <div className="ks-people-loading" role="status" aria-label={label}>
      <span className="ks-sr-only">{label}</span>
      {[0, 1, 2].map((n) => (
        <div key={n} aria-hidden="true">
          <i />
          <span />
          <b />
        </div>
      ))}
    </div>
  );
}
function Empty({
  title,
  copy,
  filtered,
  onReset,
  locale,
}: {
  title: string;
  copy: string;
  filtered?: boolean;
  onReset: () => void;
  locale: Locale;
}) {
  return (
    <div className="ks-team-empty">
      <span className="ks-empty-symbol">
        <Icon name={filtered ? "search" : "leaf"} size={30} />
      </span>
      <h2>{title}</h2>
      <p>{copy}</p>
      {filtered && (
        <button className="ks-quiet-action" onClick={onReset}>
          {locale === "sw" ? "Ondoa vichujio" : "Clear filters"}
          <Icon name="arrow" size={16} />
        </button>
      )}
    </div>
  );
}
export function TasksWeb({
  data,
  loading,
  error,
  locale,
  onOpen,
}: {
  data?: Tasks;
  loading: boolean;
  error: Error | null;
  locale: Locale;
  onOpen: (id: string) => void;
}) {
  const [filter, setFilter] = useState("open");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("due");
  const t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const tasks = data?.tasks ?? [];
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(clock);
  }, []);
  const overdue = (v: WorkTicket) =>
    v.status !== "resolved" && !!v.due_at && Date.parse(v.due_at) < now;
  const open = tasks.filter((v) => v.status !== "resolved");
  const list = tasks
    .filter(
      (v) =>
        (filter === "all" ||
          (filter === "open"
            ? v.status !== "resolved"
            : v.status === "resolved")) &&
        `${v.room_number} ${v.title} ${v.assignee_name ?? ""}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => {
      if (sort === "room")
        return a.room_number.localeCompare(b.room_number, locale, {
          numeric: true,
        });
      if (sort === "newest")
        return Date.parse(b.opened_at) - Date.parse(a.opened_at);
      if (sort === "priority") {
        const rank = (v: WorkTicket) =>
          v.priority === "urgent" ? 0 : v.priority === "high" ? 1 : 2;
        const d = rank(a) - rank(b);
        if (d) return d;
      }
      return (
        (a.due_at ? Date.parse(a.due_at) : Number.MAX_SAFE_INTEGER) -
        (b.due_at ? Date.parse(b.due_at) : Number.MAX_SAFE_INTEGER)
      );
    });
  const filtered = !!search.trim();
  return (
    <section className="ks-team-page">
      <div className="ks-page-heading">
        <div>
          <span className="ks-eyebrow">
            {t("YOUR DAY, CLEARLY", "SIKU YAKO KWA UWAZI")}
          </span>
          <h1>
            {t("My tasks", "Kazi zangu")}
            <span className="ks-heading-dot">.</span>
          </h1>
          <p>
            {t(
              "A clear next step. A little more room to focus.",
              "Hatua inayofuata iko wazi. Nafasi zaidi ya kuzingatia kazi.",
            )}
          </p>
        </div>
        <span className="ks-refresh-note">
          <i />
          {t("Updates every 30 seconds", "Husasishwa kila sekunde 30")}
        </span>
      </div>
      <Summary
        unavailable={loading || !!error}
        items={[
          {
            label: t("To do", "Zinazoendelea"),
            value: open.length,
            icon: "inbox",
          },
          {
            label: t("Urgent", "Za haraka"),
            value: open.filter((v) => v.priority === "urgent").length,
            icon: "tools",
          },
          {
            label: t("Past due", "Zimechelewa"),
            value: open.filter(overdue).length,
            icon: "clock",
          },
          {
            label: t("Completed", "Zilizokamilika"),
            value: tasks.length - open.length,
            icon: "check",
          },
        ]}
      />
      <div className="ks-people-section-head">
        <div>
          <h2>{t("Your work, in order", "Kazi zako kwa mpangilio")}</h2>
          <p>
            {t(
              "Open a task to work through its checklist and share an update.",
              "Fungua kazi kufuata orodha yake na kutoa taarifa.",
            )}
          </p>
        </div>
        <div
          className="ks-status-tabs"
          role="group"
          aria-label={t("Task status", "Hali ya kazi")}
        >
          {[
            ["open", t("Open", "Zinazoendelea")],
            ["resolved", t("Completed", "Zilizokamilika")],
            ["all", t("All", "Zote")],
          ].map(([key, label]) => (
            <button
              key={key}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="ks-team-toolbar">
        <label className="ks-people-search">
          {t("Search tasks", "Tafuta kazi")}
          <span>
            <Icon name="search" size={17} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("Room or task…", "Chumba au kazi…")}
            />
          </span>
        </label>
        <label>
          {t("Sort by", "Panga kwa")}
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="due">
              {t("Deadline · earliest", "Muda wa mwisho · mapema")}
            </option>
            <option value="priority">
              {t("Priority · urgent first", "Umuhimu · haraka kwanza")}
            </option>
            <option value="newest">{t("Newest first", "Mpya kwanza")}</option>
            <option value="room">{t("Room number", "Namba ya chumba")}</option>
          </select>
        </label>
      </div>
      {loading ? (
        <Loading label={t("Loading your work…", "Tunapakia kazi zako…")} />
      ) : error ? (
        <p className="ks-team-notice" role="alert">
          {error.message}
        </p>
      ) : !list.length ? (
        <Empty
          locale={locale}
          filtered={filtered}
          onReset={() => {
            setSearch("");
            setFilter("open");
          }}
          title={
            filtered
              ? t("Nothing matches, yet.", "Hakuna kinacholingana.")
              : filter === "resolved"
                ? t("Good work starts here.", "Kazi nzuri huanza hapa.")
                : t("A little room to breathe.", "Nafasi kidogo ya kupumua.")
          }
          copy={
            filtered
              ? t(
                  "Try a different room or task title, or clear your search.",
                  "Jaribu chumba au jina jingine la kazi, au ondoa utafutaji.",
                )
              : filter === "resolved"
                ? t(
                    "Tasks you complete will be kept here for a clear handover.",
                    "Kazi utakazokamilisha zitahifadhiwa hapa kwa makabidhiano wazi.",
                  )
                : t(
                    "You’re up to date. Your next assignment will appear here when your manager adds it.",
                    "Kazi zako ziko sawa. Kazi mpya itaonekana hapa msimamizi akiikabidhi.",
                  )
          }
        />
      ) : (
        <div className="ks-task-list">
          <div className="ks-list-caption">
            <span>
              {list.length} {t(list.length === 1 ? "task" : "tasks", "kazi")}
            </span>
            <span>
              {t("Deadlines shown in EAT", "Muda umeonyeshwa kwa EAT")}
            </span>
          </div>
          {list.map((v) => {
            const done = v.checklist.filter((c) => c.done).length,
              total = v.checklist.length,
              resolved = v.status === "resolved";
            return (
              <button
                className="ks-task-row"
                key={v.id}
                onClick={() => onOpen(v.id)}
              >
                <span className="ks-task-room">
                  <small>{t("ROOM", "CHUMBA")}</small>
                  {v.room_number}
                </span>
                <span className="ks-task-content">
                  <strong>{v.title}</strong>
                  <small>
                    <Icon name="clock" size={13} />
                    {v.due_at
                      ? `${t("Due", "Mwisho")} ${new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(v.due_at))} EAT`
                      : t("No deadline set", "Hakuna muda wa mwisho")}
                    {overdue(v) && (
                      <b className="ks-overdue">
                        {t("Past due", "Imechelewa")}
                      </b>
                    )}
                  </small>
                  <span className="ks-task-progress">
                    <progress
                      aria-label={t(
                        "Checklist progress",
                        "Maendeleo ya orodha",
                      )}
                      value={done}
                      max={total || 1}
                    />
                    <span>
                      {done}/{total} {t("steps", "hatua")}
                    </span>
                  </span>
                </span>
                <span
                  className={`ks-task-status ${resolved ? "is-active" : v.priority === "urgent" ? "is-urgent" : ""}`}
                >
                  {resolved
                    ? t("Complete", "Imekamilika")
                    : v.priority === "urgent"
                      ? t("Urgent", "Haraka")
                      : v.status === "in_progress"
                        ? t("In progress", "Inaendelea")
                        : t("To do", "Inasubiri")}
                </span>
                <Icon name="chevron" size={16} />
              </button>
            );
          })}
        </div>
      )}
      <div className="ks-people-footnote">
        <Icon name="check" size={14} />
        {t(
          "Your updates help the whole team make a better handover.",
          "Taarifa zako husaidia timu kufanya makabidhiano bora.",
        )}
      </div>
    </section>
  );
}

type Member = TeamMember & {
  email: string | null;
  access_status: "active" | "invited" | "no_access";
  access_role?: string;
};
export function TeamWeb({
  base,
  property,
  locale,
}: {
  base: string;
  property: Property;
  locale: Locale;
}) {
  const { getToken } = useAuth();
  const qc = useQueryClient();
  const t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const [selected, setSelected] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("maintenance");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("name");
  const [copied, setCopied] = useState(false);
  const team = useQuery({
    queryKey: ["team", property.id],
    queryFn: () =>
      api<{ team: Member[]; login_url: string; can_invite: boolean }>(
        getToken,
        `${base}/team`,
      ),
    refetchInterval: 30000,
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["team"] });
    void qc.invalidateQueries({ queryKey: ["workspace"] });
  };
  const invite = useMutation({
    mutationFn: () =>
      api<{ email_sent: boolean; login_url: string }>(
        getToken,
        `${base}/team/${selected}/invite`,
        { method: "POST", body: { email, access_role: role } },
      ),
    onSuccess: (v) => {
      setSelected("");
      setNotice(
        v.email_sent
          ? t(
              "Invitation sent. Your teammate can accept it in their email and open My tasks.",
              "Mwaliko umetumwa. Mfanyakazi anaweza kuupokea kwa barua pepe na kufungua Kazi zangu.",
            )
          : t(
              "Access is ready. Your teammate can sign in with their verified email using the staff link.",
              "Ufikiaji uko tayari. Mfanyakazi aingie kwa barua pepe iliyothibitishwa kupitia kiungo cha wafanyakazi.",
            ),
      );
      refresh();
    },
  });
  const add = useMutation({
    mutationFn: (body: { name: string; role: string; specialty: string }) =>
      api(getToken, `${base}/team`, { method: "POST", body }),
    onSuccess: () => {
      setAdding(false);
      setNotice(
        t(
          "Teammate added. Invite them next so they can sign in and see their work.",
          "Mfanyakazi ameongezwa. Mwalike sasa aweze kuingia na kuona kazi zake.",
        ),
      );
      refresh();
    },
  });
  const all = team.data?.team ?? [];
  const member = all.find((v) => v.id === selected);
  const filtered = !!search.trim() || filter !== "all";
  const list = all
    .filter(
      (v) =>
        (filter === "all" || v.access_status === filter) &&
        `${v.name} ${v.role} ${v.specialty} ${v.email ?? ""}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === "workload"
        ? b.open_jobs - a.open_jobs || a.name.localeCompare(b.name, locale)
        : a.name.localeCompare(b.name, locale),
    );
  const login = `${(team.data?.login_url || window.location.origin).replace(/\/$/, "")}/?view=tasks`;
  const accessName = (value: string) =>
    ({
      manager: t("Manager", "Msimamizi"),
      front_desk: t("Front desk", "Mapokezi"),
      housekeeping: t("Housekeeping", "Usafi"),
      finance: t("Finance", "Fedha"),
      maintenance: t("Maintenance", "Matengenezo"),
    })[value] || value;
  return (
    <section className="ks-team-page">
      <div className="ks-page-heading">
        <div>
          <span className="ks-eyebrow">
            {t("PEOPLE BEHIND THE STAY", "WATU NYUMA YA UKAAJI")}
          </span>
          <h1>
            {t("Your team", "Timu yako")}
            <span className="ks-heading-dot">.</span>
          </h1>
          <p>
            {t(
              "Good hospitality starts with people who know what’s next.",
              "Ukarimu mzuri huanza na watu wanaojua hatua inayofuata.",
            )}
          </p>
        </div>
        <button
          className="ks-button"
          onClick={() => {
            add.reset();
            setAdding(true);
          }}
        >
          <Icon name="plus" size={16} />
          {t("Add teammate", "Ongeza mfanyakazi")}
        </button>
      </div>
      <Summary
        unavailable={team.isPending || !!team.error}
        items={[
          { label: t("People", "Watu"), value: all.length, icon: "people" },
          {
            label: t("Access ready", "Ufikiaji tayari"),
            value: all.filter((v) => v.access_status === "active").length,
            icon: "check",
          },
          {
            label: t("Invited", "Wamealikwa"),
            value: all.filter((v) => v.access_status === "invited").length,
            icon: "inbox",
          },
          {
            label: t("Open assignments", "Kazi zinazoendelea"),
            value: all.reduce((s, v) => s + v.open_jobs, 0),
            icon: "tools",
          },
        ]}
      />
      <div className="ks-team-login">
        <span className="ks-login-symbol">
          <Icon name="globe" size={22} />
        </span>
        <div>
          <strong>
            {t(
              "One link. Everyone in the loop.",
              "Kiungo kimoja. Timu yote pamoja.",
            )}
          </strong>
          <p>
            {t(
              "Share your staff workspace. Invited teammates sign in and go straight to My tasks.",
              "Shiriki kiungo cha mfumo. Walioalikwa waingie moja kwa moja kwenye Kazi zangu.",
            )}
          </p>
          <a href={login}>{login}</a>
          <details>
            <summary>
              {t("How staff access works", "Jinsi ufikiaji unavyofanya kazi")}
            </summary>
            <p>
              {t(
                "Add a teammate, invite their verified work email, then assign a task. A directory entry alone does not grant access. My tasks refreshes every 30 seconds while open; assignment emails and push alerts are not enabled yet.",
                "Ongeza mfanyakazi, alika barua pepe yake ya kazi, kisha kabidhi kazi. Jina kwenye orodha halitoi ufikiaji. Kazi zangu husasishwa kila sekunde 30 zikiwa wazi; barua za kazi na arifa za simu bado hazijawashwa.",
              )}
            </p>
          </details>
        </div>
        <button
          className="ks-quiet-action ks-copy-link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(login);
              setCopied(true);
            } catch {
              setNotice(
                t(
                  "Copy the staff link above to share it.",
                  "Nakili kiungo cha wafanyakazi hapo juu kukishiriki.",
                ),
              );
            }
          }}
        >
          <Icon name={copied ? "check" : "arrow"} size={15} />
          {copied
            ? t("Link copied", "Kiungo kimenakiliwa")
            : t("Copy staff link", "Nakili kiungo")}
        </button>
      </div>
      {notice && (
        <div className="ks-team-notice" role="status">
          <Icon name="check" size={17} />
          <p>{notice}</p>
          <button
            aria-label={t("Dismiss message", "Funga ujumbe")}
            className="ks-icon-button"
            onClick={() => setNotice("")}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      <div className="ks-people-section-head">
        <div>
          <h2>{t("A place for every person", "Nafasi kwa kila mtu")}</h2>
          <p>
            {t(
              "Keep access clear and distribute the day’s work.",
              "Weka ufikiaji wazi na gawanya kazi za siku.",
            )}
          </p>
        </div>
        <span className="ks-directory-count">
          {team.isPending || team.error ? "—" : list.length}{" "}
          {t(list.length === 1 ? "person" : "people", "watu")}
        </span>
      </div>
      <div className="ks-team-toolbar">
        <label className="ks-people-search">
          {t("Search team", "Tafuta timu")}
          <span>
            <Icon name="search" size={17} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(
                "Name, role or email…",
                "Jina, cheo au barua pepe…",
              )}
            />
          </span>
        </label>
        <label>
          {t("Access", "Ufikiaji")}
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">{t("All people", "Watu wote")}</option>
            <option value="active">{t("Active", "Hai")}</option>
            <option value="invited">{t("Invited", "Wamealikwa")}</option>
            <option value="no_access">
              {t("No login yet", "Hawana akaunti")}
            </option>
          </select>
        </label>
        <label>
          {t("Sort by", "Panga kwa")}
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="name">{t("Name · A–Z", "Jina · A–Z")}</option>
            <option value="workload">
              {t("Most assignments", "Kazi nyingi kwanza")}
            </option>
          </select>
        </label>
      </div>
      {team.isPending ? (
        <Loading label={t("Loading team…", "Tunapakia timu…")} />
      ) : team.error ? (
        <div className="ks-team-notice" role="alert">
          <p>{team.error.message}</p>
          <button
            className="ks-quiet-action"
            onClick={() => void team.refetch()}
          >
            {t("Try again", "Jaribu tena")}
          </button>
        </div>
      ) : !list.length ? (
        <Empty
          locale={locale}
          filtered={filtered}
          onReset={() => {
            setFilter("all");
            setSearch("");
          }}
          title={
            filtered
              ? t("No one matches this view.", "Hakuna anayelingana hapa.")
              : t("Your people belong here.", "Watu wako wana nafasi hapa.")
          }
          copy={
            filtered
              ? t(
                  "Try another name or clear your filters to see the whole team.",
                  "Jaribu jina jingine au ondoa vichujio kuona timu nzima.",
                )
              : t(
                  "Add your first teammate, then invite them to their own workspace.",
                  "Ongeza mfanyakazi wako wa kwanza, kisha mwalike kwenye mfumo.",
                )
          }
        />
      ) : (
        <div className="ks-team-grid">
          {list.map((v) => (
            <article className="ks-teammate" key={v.id}>
              <div className="ks-teammate-top">
                <span className="ks-person-avatar">
                  {v.name
                    .trim()
                    .split(/\s+/)
                    .map((s) => s[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <span
                  className={`ks-task-status ${v.access_status === "active" ? "is-active" : ""}`}
                >
                  {v.access_status === "active"
                    ? t("Access ready", "Ufikiaji tayari")
                    : v.access_status === "invited"
                      ? t("Invited", "Amealikwa")
                      : t("No login yet", "Hana akaunti")}
                </span>
              </div>
              <h2>{v.name}</h2>
              <p className="ks-person-role">{v.role}</p>
              <p className="ks-person-specialty">
                {v.specialty ||
                  t("Part of your hotel team", "Sehemu ya timu ya hoteli")}
              </p>
              <div className="ks-person-workload">
                <span>
                  {t("Open assignments", "Kazi zinazoendelea")}
                  <strong>{v.open_jobs}</strong>
                </span>
                <progress
                  aria-label={t("Assignment capacity", "Uwezo wa kazi")}
                  value={v.open_jobs}
                  max={Math.max(v.capacity || 1, v.open_jobs)}
                />
                <small>
                  {v.open_jobs
                    ? `${v.open_jobs} / ${v.capacity} ${t("planned capacity", "uwezo uliopangwa")}`
                    : t(
                        "Room for the next assignment",
                        "Nafasi kwa kazi inayofuata",
                      )}
                </small>
              </div>
              <div className="ks-person-access">
                {v.email ? (
                  <span className="ks-team-email">{v.email}</span>
                ) : (
                  <span>
                    {t("Invite to enable sign-in", "Alika kuwezesha kuingia")}
                  </span>
                )}
                {v.access_status === "active" ? (
                  <span className="ks-person-ready">
                    <Icon name="check" size={14} />
                    {accessName(v.access_role || "maintenance")}
                  </span>
                ) : (
                  <button
                    className="ks-quiet-action"
                    disabled={!team.data?.can_invite}
                    onClick={() => {
                      setSelected(v.id);
                      setEmail(
                        v.email?.endsWith(".example") ? "" : v.email || "",
                      );
                      setRole(v.access_role || "maintenance");
                      invite.reset();
                    }}
                  >
                    {v.access_status === "invited"
                      ? t("Resend invitation", "Tuma mwaliko tena")
                      : t("Invite to workspace", "Alika kwenye mfumo")}
                    <Icon name="arrow" size={15} />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      <div className="ks-people-footnote">
        <Icon name="people" size={15} />
        {t(
          "Job titles describe your team. Access roles control what each person can do.",
          "Vyeo vinaeleza timu yako. Majukumu ya ufikiaji yanaamua kila mtu anachoweza kufanya.",
        )}
      </div>
      {(adding || !!member) && (
        <WorkspaceDialog
          label={
            adding
              ? t("Add teammate", "Ongeza mfanyakazi")
              : t("Invite teammate", "Alika mfanyakazi")
          }
          onClose={() => {
            setAdding(false);
            setSelected("");
          }}
          busy={add.isPending || invite.isPending}
        >
          <div className="ks-person-dialog">
            <div className="ks-person-dialog-top">
              <span className="ks-eyebrow">{t("YOUR TEAM", "TIMU YAKO")}</span>
              <button
                className="ks-workspace-back"
                aria-label={t("Back to team", "Rudi kwenye timu")}
                disabled={add.isPending || invite.isPending}
                onClick={() => {
                  setAdding(false);
                  setSelected("");
                }}
              >
                <span className="ks-back-arrow">
                  <Icon name="arrow" size={16} />
                </span>
                {t("Back", "Rudi")}
              </button>
            </div>
            <h2>
              {adding
                ? t(
                    "A new face, a shared purpose.",
                    "Mtu mpya, lengo la pamoja.",
                  )
                : `${t("Invite", "Mwalike")} ${member?.name}`}
            </h2>
            <p>
              {adding
                ? t(
                    "Start with their name and job. You’ll invite them to sign in next.",
                    "Anza na jina na kazi yake. Kisha utamwalika kuingia.",
                  )
                : t(
                    "A personal sign-in, with the right access to this hotel.",
                    "Akaunti binafsi, yenye ufikiaji unaofaa kwa hoteli hii.",
                  )}
            </p>
            {adding ? (
              <form
                className="ks-team-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = new FormData(e.currentTarget);
                  add.mutate({
                    name: String(d.get("name")).trim(),
                    role: String(d.get("role")).trim(),
                    specialty: String(d.get("specialty")).trim(),
                  });
                }}
              >
                <label>
                  {t("Full name", "Jina kamili")}
                  <input
                    name="name"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={100}
                  />
                </label>
                <label>
                  {t("Job title", "Cheo")}
                  <input
                    name="role"
                    placeholder={t(
                      "e.g. Maintenance technician",
                      "mf. Fundi wa matengenezo",
                    )}
                    required
                    minLength={2}
                    maxLength={100}
                  />
                </label>
                <label>
                  {t("Specialty · optional", "Utaalamu · hiari")}
                  <input name="specialty" maxLength={100} />
                </label>
                {add.error && <p role="alert">{add.error.message}</p>}
                <button className="ks-button" disabled={add.isPending}>
                  {add.isPending
                    ? t("Saving…", "Inahifadhi…")
                    : t("Save teammate", "Hifadhi mfanyakazi")}
                  <Icon name="arrow" size={16} />
                </button>
              </form>
            ) : (
              <form
                className="ks-team-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  invite.mutate();
                }}
              >
                <label>
                  {t("Verified work email", "Barua pepe ya kazi")}
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label>
                  {t("Access role", "Jukumu la ufikiaji")}
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    {[
                      ...(property.role === "owner" ? ["manager"] : []),
                      "front_desk",
                      "housekeeping",
                      "finance",
                      "maintenance",
                    ].map((r) => (
                      <option key={r} value={r}>
                        {accessName(r)}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="ks-access-help">
                  {role === "maintenance"
                    ? t(
                        "Can view and update their own assigned work. Cannot approve costs or manage hotel access.",
                        "Anaweza kuona na kusasisha kazi alizopewa. Hawezi kuidhinisha gharama au kusimamia ufikiaji.",
                      )
                    : t(
                        "This role grants access to this hotel’s relevant workspace. Check the email and role before sending.",
                        "Jukumu hili linatoa ufikiaji wa sehemu zinazohusika za hoteli hii. Hakiki barua pepe na jukumu kabla ya kutuma.",
                      )}
                </p>
                {invite.error && <p role="alert">{invite.error.message}</p>}
                <button className="ks-button" disabled={invite.isPending}>
                  {invite.isPending
                    ? t("Sending…", "Inatuma…")
                    : t("Send invitation", "Tuma mwaliko")}
                  <Icon name="arrow" size={16} />
                </button>
              </form>
            )}
            <button
              className="ks-quiet-action ks-person-cancel"
              disabled={add.isPending || invite.isPending}
              onClick={() => {
                setAdding(false);
                setSelected("");
              }}
            >
              {t("Cancel", "Ghairi")}
            </button>
          </div>
        </WorkspaceDialog>
      )}
    </section>
  );
}
