import { useState } from "react";
import { useAuth } from "@clerk/expo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Property } from "./api";
import { type TeamMember, type WorkTicket } from "./DashboardWeb";
import { WorkspaceIcon as Icon } from "./WorkspaceIcon";

export type Tasks = { tasks: WorkTicket[]; open_count: number };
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
  locale: "en" | "sw";
  onOpen: (id: string) => void;
}) {
  const [filter, setFilter] = useState("open");
  const [search, setSearch] = useState("");
  const t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const list = (data?.tasks ?? []).filter(
    (v) =>
      (filter === "all" ||
        (filter === "open"
          ? v.status !== "resolved"
          : v.status === "resolved")) &&
      `${v.room_number} ${v.title}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <section className="ks-team-page">
      <div className="ks-page-heading">
        <div>
          <span className="ks-eyebrow">
            {t("YOUR DAY, CLEARLY", "SIKU YAKO KWA UWAZI")}
          </span>
          <h1>{t("My tasks", "Kazi zangu")}</h1>
          <p>
            {t(
              "Your assigned work, deadlines, and next steps. Updates appear every 30 seconds.",
              "Kazi ulizopewa, muda wa mwisho na hatua zinazofuata. Taarifa husasishwa kila sekunde 30.",
            )}
          </p>
        </div>
        <span className="ks-task-total">
          {data?.open_count ?? 0} {t("open", "zinaendelea")}
        </span>
      </div>
      <div className="ks-team-toolbar">
        <label>
          {t("Search tasks", "Tafuta kazi")}
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Room or issue…", "Chumba au tatizo…")}
          />
        </label>
        <label>
          {t("Show", "Onyesha")}
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="open">
              {t("Open tasks", "Kazi zinazoendelea")}
            </option>
            <option value="resolved">{t("Completed", "Zilizokamilika")}</option>
            <option value="all">{t("All tasks", "Kazi zote")}</option>
          </select>
        </label>
      </div>
      {loading ? (
        <p role="status">{t("Loading your work…", "Tunapakia kazi zako…")}</p>
      ) : error ? (
        <p role="alert">{error.message}</p>
      ) : !list.length ? (
        <div className="ks-team-empty">
          <Icon name="check" size={30} />
          <h2>{t("A little room to breathe.", "Nafasi kidogo ya kupumua.")}</h2>
          <p>
            {t(
              "No matching tasks. Your manager’s assignments will appear here once your account is linked in Team.",
              "Hakuna kazi hapa. Kazi za msimamizi zitaonekana baada ya akaunti yako kuunganishwa kwenye Timu.",
            )}
          </p>
        </div>
      ) : (
        <div className="ks-task-list">
          {list.map((v) => (
            <button
              className="ks-task-row"
              key={v.id}
              onClick={() => onOpen(v.id)}
            >
              <span className="ks-task-room">{v.room_number}</span>
              <span>
                <strong>{v.title}</strong>
                <small>
                  {v.assignee_name} ·{" "}
                  {v.due_at
                    ? `${t("Due", "Mwisho")} ${new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(v.due_at))} EAT`
                    : t("No deadline", "Hakuna muda wa mwisho")}
                </small>
              </span>
              <span className="ks-task-status">
                {v.status === "resolved"
                  ? t("Complete", "Imekamilika")
                  : v.priority === "urgent"
                    ? t("Urgent", "Haraka")
                    : t("In progress", "Inaendelea")}
              </span>
              <Icon name="chevron" />
            </button>
          ))}
        </div>
      )}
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
  locale: "en" | "sw";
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
  const team = useQuery({
    queryKey: ["team", property.id],
    queryFn: () =>
      api<{ team: Member[]; login_url: string; can_invite: boolean }>(
        getToken,
        `${base}/team`,
      ),
  });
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
              "Invitation sent. Your teammate should accept it from their email, then open My tasks.",
              "Mwaliko umetumwa. Mfanyakazi akubali kwenye barua pepe, kisha afungue Kazi zangu.",
            )
          : t(
              "This email already has an account. Ask your teammate to sign in at the staff link below; access is matched to their verified email.",
              "Barua pepe hii ina akaunti. Mwombe mfanyakazi aingie kwa kiungo hapa chini; ufikiaji unaunganishwa na barua pepe iliyothibitishwa.",
            ),
      );
      void qc.invalidateQueries({ queryKey: ["team"] });
      void qc.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  const add = useMutation({
    mutationFn: (body: { name: string; role: string; specialty: string }) =>
      api(getToken, `${base}/team`, { method: "POST", body }),
    onSuccess: () => {
      setAdding(false);
      void qc.invalidateQueries({ queryKey: ["team"] });
      void qc.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  const list = (team.data?.team ?? []).filter(
    (v) =>
      (filter === "all" || v.access_status === filter) &&
      `${v.name} ${v.role} ${v.email ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <section className="ks-team-page">
      <div className="ks-page-heading">
        <div>
          <span className="ks-eyebrow">
            {t("PEOPLE BEHIND THE STAY", "WATU NYUMA YA UKAAJI")}
          </span>
          <h1>{t("Your team", "Timu yako")}</h1>
          <p>
            {t(
              "Give each person a verified login before assigning work. A directory name alone does not grant access.",
              "Mpe kila mtu akaunti iliyothibitishwa kabla ya kumpa kazi. Jina kwenye orodha pekee halitoi ufikiaji.",
            )}
          </p>
        </div>
        <button className="ks-button" onClick={() => setAdding(!adding)}>
          <Icon name="plus" size={16} />
          {t("Add teammate", "Ongeza mfanyakazi")}
        </button>
      </div>
      <div className="ks-team-login">
        <Icon name="globe" />
        <div>
          <strong>
            {t("One staff sign-in link", "Kiungo kimoja cha wafanyakazi")}
          </strong>
          <a
            href={`${team.data?.login_url || window.location.origin}/?view=tasks`}
          >
            {team.data?.login_url || window.location.origin}/?view=tasks
          </a>
          <p>
            {t(
              "After login, My tasks shows assigned work and the sidebar count refreshes every 30 seconds. Assignment emails and push alerts are not enabled.",
              "Baada ya kuingia, Kazi zangu huonyesha kazi ulizopewa na idadi husasishwa kila sekunde 30. Barua za kazi na arifa za simu bado hazijawashwa.",
            )}
          </p>
        </div>
      </div>
      {notice && (
        <p className="ks-team-notice" role="status">
          {notice}
        </p>
      )}
      {adding && (
        <form
          className="ks-team-form"
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            add.mutate({
              name: String(d.get("name")),
              role: String(d.get("role")),
              specialty: String(d.get("specialty")),
            });
          }}
        >
          <label>
            {t("Full name", "Jina kamili")}
            <input name="name" required minLength={2} maxLength={100} />
          </label>
          <label>
            {t("Job title", "Cheo")}
            <input name="role" required minLength={2} maxLength={100} />
          </label>
          <label>
            {t("Specialty", "Utaalamu")}
            <input name="specialty" maxLength={100} />
          </label>
          <button className="ks-button" disabled={add.isPending}>
            {t("Save teammate", "Hifadhi mfanyakazi")}
          </button>
          {add.error && <p role="alert">{add.error.message}</p>}
        </form>
      )}
      <div className="ks-team-toolbar">
        <label>
          {t("Search team", "Tafuta timu")}
          <input value={search} onChange={(e) => setSearch(e.target.value)} />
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
      </div>
      {team.error && <p role="alert">{team.error.message}</p>}
      {team.isPending && (
        <p role="status">{t("Loading team…", "Tunapakia timu…")}</p>
      )}
      <div className="ks-team-grid">
        {list.map((v) => (
          <article className="ks-teammate" key={v.id}>
            <div className="ks-teammate-top">
              <span className="ks-avatar">
                {v.name
                  .split(" ")
                  .map((s) => s[0])
                  .slice(0, 2)
                  .join("")}
              </span>
              <span className="ks-task-status">
                {v.access_status === "active"
                  ? t("Active", "Hai")
                  : v.access_status === "invited"
                    ? t("Invited", "Amealikwa")
                    : t("No login yet", "Hana akaunti")}
              </span>
            </div>
            <h2>{v.name}</h2>
            <p>
              {v.role} · {v.specialty}
            </p>
            <small>
              {v.open_jobs} {t("open assignments", "kazi zinazoendelea")}
            </small>
            {v.email && <p className="ks-team-email">{v.email}</p>}
            {v.access_status !== "active" && (
              <button
                className="ks-quiet-action"
                disabled={!team.data?.can_invite}
                onClick={() => {
                  setSelected(v.id);
                  setEmail(v.email?.endsWith(".example") ? "" : v.email || "");
                  setRole(v.access_role || "maintenance");
                  invite.reset();
                }}
              >
                {v.access_status === "invited"
                  ? t("Resend invitation", "Tuma mwaliko tena")
                  : t("Invite to workspace", "Alika kwenye mfumo")}{" "}
                <Icon name="arrow" size={14} />
              </button>
            )}
            {selected === v.id && (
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
                        {
                          {
                            manager: t("Manager", "Msimamizi"),
                            front_desk: t("Front desk", "Mapokezi"),
                            housekeeping: t("Housekeeping", "Usafi"),
                            finance: t("Finance", "Fedha"),
                            maintenance: t(
                              "Maintenance · own tasks only",
                              "Matengenezo · kazi zake tu",
                            ),
                          }[r]
                        }
                      </option>
                    ))}
                  </select>
                </label>
                <p>
                  {t(
                    "This grants access to this hotel. Confirm the address and role before sending.",
                    "Hii inatoa ufikiaji wa hoteli hii. Hakiki anwani na jukumu kabla ya kutuma.",
                  )}
                </p>
                <button className="ks-button" disabled={invite.isPending}>
                  {t("Send invitation", "Tuma mwaliko")}
                </button>
                <button
                  type="button"
                  className="ks-quiet-action"
                  onClick={() => setSelected("")}
                >
                  {t("Cancel", "Ghairi")}
                </button>
                {invite.error && <p role="alert">{invite.error.message}</p>}
              </form>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
