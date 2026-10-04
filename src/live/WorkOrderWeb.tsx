import { useState } from "react";
import { useAuth } from "@clerk/expo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Property } from "./api";
import { type Workspace, type WorkTicket } from "./DashboardWeb";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { WorkspaceIcon as Icon } from "./WorkspaceIcon";
export function WorkOrderWeb({
  base,
  ticketId,
  property,
  locale,
  onClose,
}: {
  base: string;
  ticketId: string;
  property: Property;
  locale: "en" | "sw";
  onClose: () => void;
}) {
  const { getToken } = useAuth();
  const qc = useQueryClient();
  const t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const money = (value: number | string) =>
    `TZS ${Number(value).toLocaleString(locale === "sw" ? "sw-TZ" : "en-TZ")}`;
  const [step, setStep] = useState<
    "detail" | "assign" | "confirm" | "extra" | "request"
  >("detail");
  const [person, setPerson] = useState("");
  const [estimate, setEstimate] = useState("85000");
  const [due, setDue] = useState(() =>
    new Date(Date.now() + 3 * 3600000 + 3 * 3600000).toISOString().slice(0, 16),
  );
  const [note, setNote] = useState("");
  const [extra, setExtra] = useState("");
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const details = useQuery({
    queryKey: ["work-order", property.id, ticketId],
    queryFn: () =>
      api<{
        ticket: WorkTicket;
        can_update: boolean;
        events: {
          id: string;
          action: string;
          note: string;
          created_at: string;
        }[];
      }>(getToken, `${base}/work-orders/${ticketId}`),
  });
  const overview = useQuery({
    queryKey: ["workspace", property.id, 14],
    queryFn: () =>
      api<{ workspace: Workspace }>(getToken, `${base}/workspace?days=14`),
    enabled: ["owner", "manager"].includes(property.role),
  });
  const action = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api(getToken, `${base}/work-orders/${ticketId}`, {
        method: "PATCH",
        body,
      }),
    onSuccess: () => {
      for (const key of [
        "work-order",
        "workspace",
        "ops-maintenance",
        "web-rooms",
        "my-tasks",
      ])
        void qc.invalidateQueries({ queryKey: [key, property.id] });
      setStep("detail");
      setNote("");
      setNotice(
        t("Saved to this work order.", "Imehifadhiwa kwenye kazi hii."),
      );
    },
  });
  const ticket = details.data?.ticket;
  const canManage = ["owner", "manager"].includes(property.role);
  const canWork = details.data?.can_update ?? canManage;
  const team = overview.data?.workspace.team ?? [];
  const selected = team.find((v) => v.id === person);
  const run = (body: Record<string, unknown>) => {
    setNotice("");
    action.mutate(body);
  };
  const stage =
    ticket?.status === "resolved"
      ? 3
      : ticket?.status === "in_progress"
        ? 2
        : 0;
  return (
    <WorkspaceDialog
      onClose={onClose}
      label={t("Work order", "Kazi ya matengenezo")}
      busy={action.isPending}
    >
      <div className="ks-workorder-top">
        <span>
          <Icon name="tools" size={16} />
          {t("Maintenance", "Matengenezo")} <span>/</span>{" "}
          {ticket ? t("Room", "Chumba") + " " + ticket.room_number : "…"}
        </span>
        <button
          className="ks-workspace-back"
          onClick={() => (step === "detail" ? onClose() : setStep("detail"))}
          disabled={action.isPending}
          aria-label={
            step === "detail"
              ? t("Back to workspace", "Rudi kwenye sehemu ya kazi")
              : t("Back to work order", "Rudi kwenye kazi ya matengenezo")
          }
        >
          <span className="ks-back-arrow">
            <Icon name="arrow" size={16} />
          </span>
          {t("Back", "Rudi")}
        </button>
      </div>
      {details.isPending ? (
        <div className="ks-workorder-loading" role="status">
          {t("Opening work order…", "Inafungua kazi…")}
        </div>
      ) : details.error ? (
        <p role="alert">{String(details.error)}</p>
      ) : (
        ticket && (
          <div className="ks-workorder-body" key={step}>
            <div className="ks-workorder-title">
              <div>
                {step !== "detail" && (
                  <button
                    className="ks-text-action"
                    onClick={() => setStep("detail")}
                  >
                    <span className="ks-back-arrow">
                      <Icon name="arrow" size={16} />
                    </span>
                    {t("Work order", "Kazi ya matengenezo")}
                  </button>
                )}
                <h2>
                  {step === "assign"
                    ? t("Find the right person.", "Chagua mtaalamu sahihi.")
                    : step === "confirm"
                      ? t("A clear handoff.", "Makabidhiano yaliyo wazi.")
                      : step === "extra"
                        ? t("Review the extra cost.", "Kagua gharama ya ziada.")
                        : step === "request"
                          ? t(
                              "Request an adjustment.",
                              "Omba mabadiliko ya gharama.",
                            )
                          : ticket.title}
                </h2>
                <p>
                  {t("Room", "Chumba")} {ticket.room_number} ·{" "}
                  {ticket.room_type}{" "}
                  <span
                    className={`ks-tag ${ticket.priority === "urgent" ? "ks-tag-urgent" : ""}`}
                  >
                    {ticket.priority === "urgent"
                      ? t("Urgent", "Haraka")
                      : t("Routine", "Kawaida")}
                  </span>
                </p>
              </div>
              {property.is_reference && (
                <span className="ks-reference-pill">
                  {t("Reference work order", "Kazi ya mfano")}
                </span>
              )}
            </div>
            {action.error && (
              <p role="alert" className="ks-feedback ks-feedback-error">
                {String(action.error)}
              </p>
            )}
            {notice && (
              <p role="status" className="ks-feedback">
                {notice}
              </p>
            )}
            {step === "detail" && (
              <div className="ks-workorder-grid">
                <div>
                  <section className="ks-workorder-section">
                    <div className="ks-card-heading">
                      <span>
                        <Icon name="inbox" size={15} />
                        {t("Request details", "Taarifa za ombi")}
                      </span>
                    </div>
                    <div className="ks-workorder-facts">
                      <div>
                        <small>{t("Status", "Hali")}</small>
                        <strong>
                          {ticket.status === "open"
                            ? t("Awaiting assignment", "Inasubiri kukabidhiwa")
                            : ticket.status === "in_progress"
                              ? t("In progress", "Inaendelea")
                              : t("Resolved", "Imetatuliwa")}
                        </strong>
                      </div>
                      <div>
                        <small>{t("Assigned to", "Amekabidhiwa")}</small>
                        <strong>
                          {ticket.assignee_name ??
                            t("Not assigned", "Haijakabidhiwa")}
                        </strong>
                      </div>
                      <div>
                        <small>
                          {t("Approved budget", "Bajeti iliyoidhinishwa")}
                        </small>
                        <strong>{money(ticket.approved_tzs)}</strong>
                      </div>
                    </div>
                  </section>
                  <section className="ks-workorder-section">
                    <div className="ks-card-heading">
                      <span>
                        <Icon name="people" size={15} />
                        {t("What the team reported", "Taarifa kutoka kwa timu")}
                      </span>
                    </div>
                    <p className="ks-workorder-description">
                      {ticket.notes ||
                        t(
                          "No further details recorded.",
                          "Hakuna maelezo ya ziada.",
                        )}
                    </p>
                  </section>
                  <section className="ks-workorder-section">
                    <div className="ks-card-heading">
                      <span>
                        <Icon name="clock" size={15} />
                        {t("Work progress", "Maendeleo ya kazi")}
                      </span>
                    </div>
                    <ol className="ks-progress-track">
                      {[
                        t("Reported", "Imeripotiwa"),
                        t("Assigned", "Imekabidhiwa"),
                        t("In progress", "Inaendelea"),
                        t("Completed", "Imekamilika"),
                      ].map((label, i) => (
                        <li
                          key={label}
                          className={i <= stage ? "is-complete" : ""}
                        >
                          <span>
                            {i <= stage ? (
                              <Icon name="check" size={12} />
                            ) : (
                              i + 1
                            )}
                          </span>
                          <small>{label}</small>
                        </li>
                      ))}
                    </ol>
                    <div className="ks-work-checklist">
                      {ticket.checklist.map((item, index) => (
                        <label key={item.label}>
                          <input
                            type="checkbox"
                            checked={item.done}
                            disabled={
                              !canWork ||
                              action.isPending ||
                              ticket.status === "resolved"
                            }
                            onChange={(e) =>
                              run({
                                action: "checklist",
                                checklist: ticket.checklist.map((v, i) =>
                                  i === index
                                    ? { ...v, done: e.target.checked }
                                    : v,
                                ),
                              })
                            }
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>
                    {ticket.status !== "resolved" && canWork && (
                      <button
                        className="ks-quiet-action"
                        disabled={
                          action.isPending ||
                          !ticket.checklist.length ||
                          ticket.checklist.some((i) => !i.done) ||
                          Number(ticket.requested_extra_tzs) > 0
                        }
                        onClick={() => run({ action: "resolve" })}
                      >
                        {t(
                          "Complete repair & send for inspection",
                          "Kamilisha na peleka kwa ukaguzi",
                        )}
                        <Icon name="arrow" size={16} />
                      </button>
                    )}
                  </section>
                  <section className="ks-workorder-section">
                    <div className="ks-card-heading">
                      <span>
                        <Icon name="clock" size={15} />
                        {t("Activity", "Historia ya kazi")}
                      </span>
                    </div>
                    <div className="ks-event-list">
                      {details.data?.events.map((event) => (
                        <div key={event.id}>
                          <span className="ks-event-dot" />
                          <div>
                            <strong>
                              {event.note || event.action.replaceAll("_", " ")}
                            </strong>
                            <small>
                              {new Intl.DateTimeFormat(
                                locale === "sw" ? "sw-TZ" : "en-TZ",
                                {
                                  day: "numeric",
                                  month: "short",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  timeZone: "Africa/Dar_es_Salaam",
                                },
                              ).format(new Date(event.created_at))}
                            </small>
                          </div>
                        </div>
                      ))}
                    </div>
                    {canWork && (
                      <form
                        className="ks-work-note"
                        onSubmit={(e) => {
                          e.preventDefault();
                          run({ action: "note", note });
                        }}
                      >
                        <label className="ks-sr-only" htmlFor="work-note">
                          {t("Add a note", "Ongeza maelezo")}
                        </label>
                        <input
                          id="work-note"
                          required
                          minLength={3}
                          maxLength={1000}
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder={t(
                            "Add a handover note…",
                            "Ongeza maelezo ya makabidhiano…",
                          )}
                        />
                        <button
                          className="ks-icon-button"
                          disabled={action.isPending || note.trim().length < 3}
                          aria-label={t("Save note", "Hifadhi maelezo")}
                        >
                          <Icon name="plus" />
                        </button>
                      </form>
                    )}
                  </section>
                </div>
                <aside>
                  {Number(ticket.requested_extra_tzs) > 0 ? (
                    <section className="ks-approval-card">
                      <div className="ks-eyebrow">
                        {t("YOUR DECISION", "UAMUZI WAKO")}
                      </div>
                      <h3>
                        {t(
                          "A small change to the plan.",
                          "Mabadiliko kidogo kwenye mpango.",
                        )}
                      </h3>
                      <p>{ticket.extra_reason}</p>
                      <dl>
                        <div>
                          <dt>{t("Approved so far", "Iliyoidhinishwa")}</dt>
                          <dd>{money(ticket.approved_tzs)}</dd>
                        </div>
                        <div>
                          <dt>{t("Additional work", "Kazi ya ziada")}</dt>
                          <dd>{money(ticket.requested_extra_tzs)}</dd>
                        </div>
                        <div className="ks-cost-total">
                          <dt>{t("New total", "Jumla mpya")}</dt>
                          <dd>
                            {money(
                              Number(ticket.approved_tzs) +
                                Number(ticket.requested_extra_tzs),
                            )}
                          </dd>
                        </div>
                      </dl>
                      {canManage && (
                        <button
                          className="ks-button"
                          onClick={() => setStep("extra")}
                        >
                          {t("Review & approve", "Kagua na uidhinishe")}
                          <Icon name="arrow" size={16} />
                        </button>
                      )}
                    </section>
                  ) : ticket.status === "open" ? (
                    <section className="ks-next-action">
                      <div className="ks-eyebrow">
                        {t("NEXT STEP", "HATUA INAYOFUATA")}
                      </div>
                      <h3>
                        {t(
                          "Put the right person on it.",
                          "Mkabidhi mtu sahihi.",
                        )}
                      </h3>
                      <p>
                        {t(
                          "Choose a team member, agree a budget, and set a time to have the room ready.",
                          "Chagua mtaalamu, kubaliana bajeti, na weka muda wa kukamilisha.",
                        )}
                      </p>
                      {canManage && (
                        <button
                          className="ks-button"
                          onClick={() => {
                            setEstimate(ticket.estimate_tzs || "85000");
                            setStep("assign");
                          }}
                        >
                          {t("Assign work order", "Kabidhi kazi")}
                          <Icon name="arrow" size={16} />
                        </button>
                      )}
                    </section>
                  ) : (
                    <section className="ks-next-action">
                      <div className="ks-eyebrow">
                        {t("ROOM HANDOVER", "MAKABIDHIANO YA CHUMBA")}
                      </div>
                      <h3>
                        {ticket.status === "resolved"
                          ? t("Ready for a fresh look.", "Tayari kwa ukaguzi.")
                          : t(
                              "One less thing to worry about.",
                              "Kazi inaendelea kwa utulivu.",
                            )}
                      </h3>
                      <p>
                        {ticket.status === "resolved"
                          ? t(
                              "Housekeeping inspects the room before the next guest arrives.",
                              "Usafi hukagua chumba kabla ya mgeni ajaye.",
                            )
                          : t(
                              "Track the checklist here. A completed repair returns the room to housekeeping for inspection.",
                              "Fuata orodha ya kazi. Matengenezo yakikamilika, chumba hurudi kwa ukaguzi.",
                            )}
                      </p>
                      {canWork && ticket.status === "in_progress" && (
                        <button
                          className="ks-quiet-action"
                          onClick={() => setStep("request")}
                        >
                          {t("Request extra cost", "Omba gharama ya ziada")}
                        </button>
                      )}
                    </section>
                  )}
                  <section className="ks-workorder-section">
                    <div className="ks-card-heading">
                      <span>
                        <Icon name="rooms" size={15} />
                        {t("Room access", "Ufikiaji wa chumba")}
                      </span>
                    </div>
                    <dl className="ks-detail-list">
                      <div>
                        <dt>{t("Room", "Chumba")}</dt>
                        <dd>{ticket.room_number}</dd>
                      </div>
                      <div>
                        <dt>{t("Availability", "Upatikanaji")}</dt>
                        <dd>
                          {ticket.status === "resolved"
                            ? t("Needs inspection", "Kinahitaji ukaguzi")
                            : t(
                                "Blocked during repair",
                                "Kimezuiwa kwa matengenezo",
                              )}
                        </dd>
                      </div>
                      <div>
                        <dt>{t("Due", "Mwisho")}</dt>
                        <dd>
                          {ticket.due_at
                            ? new Intl.DateTimeFormat(
                                locale === "sw" ? "sw-TZ" : "en-TZ",
                                {
                                  day: "numeric",
                                  month: "short",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  timeZone: "Africa/Dar_es_Salaam",
                                },
                              ).format(new Date(ticket.due_at))
                            : "—"}
                        </dd>
                      </div>
                    </dl>
                  </section>
                </aside>
              </div>
            )}
            {step === "assign" && (
              <div className="ks-workorder-grid">
                <section className="ks-workorder-section">
                  <div className="ks-card-heading">
                    <span>
                      <Icon name="people" size={15} />
                      {t("Property team", "Timu ya hoteli")}
                    </span>
                    <span>
                      {team.length} {t("people", "watu")}
                    </span>
                  </div>
                  {team.map((member) => (
                    <button
                      key={member.id}
                      className={`ks-assignee-row ${person === member.id ? "is-selected" : ""}`}
                      onClick={() => setPerson(member.id)}
                    >
                      <span className="ks-radio-dot">
                        {person === member.id && (
                          <Icon name="check" size={12} />
                        )}
                      </span>
                      <span className="ks-avatar">
                        {member.name
                          .split(" ")
                          .map((v) => v[0])
                          .join("")}
                      </span>
                      <span>
                        <strong>{member.name}</strong>
                        <small>
                          {member.specialty} ·{" "}
                          {member.has_login
                            ? t("Login linked", "Akaunti imeunganishwa")
                            : t("Invite needed", "Anahitaji mwaliko")}
                        </small>
                      </span>
                      <span className="ks-assignee-load">
                        <small>
                          {member.open_jobs} / {member.capacity}{" "}
                          {t("jobs", "kazi")}
                        </small>
                        <i>
                          <b
                            style={{
                              width: `${Math.min(100, (member.open_jobs / member.capacity) * 100)}%`,
                            }}
                          />
                        </i>
                      </span>
                    </button>
                  ))}
                  <p className="ks-hint">
                    {t(
                      "Assignments appear in My tasks after the teammate’s verified account is linked through Team & access. Automatic assignment emails are not enabled.",
                      "Kazi huonekana kwenye Kazi zangu baada ya akaunti kuunganishwa kupitia Timu na ufikiaji. Barua za kazi bado hazijawashwa.",
                    )}
                  </p>
                </section>
                <form
                  className="ks-next-action ks-assignment-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setStep("confirm");
                  }}
                >
                  <div className="ks-eyebrow">
                    {t("THE HANDOFF", "MAKABIDHIANO")}
                  </div>
                  <h3>
                    {selected?.name ?? t("Choose a person", "Chagua mtu")}
                  </h3>
                  <label>
                    {t("Due date & time (EAT)", "Tarehe na saa (EAT)")}
                    <input
                      type="datetime-local"
                      required
                      value={due}
                      onChange={(e) => setDue(e.target.value)}
                    />
                  </label>
                  <label>
                    {t("Approved budget (TZS)", "Bajeti (TZS)")}
                    <input
                      type="number"
                      required
                      min="1"
                      step="1"
                      value={estimate}
                      onChange={(e) => setEstimate(e.target.value)}
                    />
                  </label>
                  <button
                    className="ks-button"
                    disabled={!person || Number(estimate) <= 0}
                  >
                    {t("Review assignment", "Kagua makabidhiano")}
                    <Icon name="arrow" size={16} />
                  </button>
                </form>
              </div>
            )}
            {step === "confirm" && (
              <section className="ks-confirm-card">
                <span className="ks-confirm-icon">
                  <Icon name="people" size={26} />
                </span>
                <h3>
                  {t("Assign this job to", "Mkabidhi kazi hii")}{" "}
                  {selected?.name}?
                </h3>
                <p>
                  {ticket.title} · {t("Room", "Chumba")} {ticket.room_number}
                </p>
                <dl>
                  <div>
                    <dt>{t("Budget", "Bajeti")}</dt>
                    <dd>{money(Number(estimate))}</dd>
                  </div>
                  <div>
                    <dt>{t("Due (EAT)", "Mwisho (EAT)")}</dt>
                    <dd>{due.replace("T", " · ")}</dd>
                  </div>
                </dl>
                <p className="ks-hint">
                  {t(
                    "The job and budget will be recorded in the work-order history.",
                    "Kazi na bajeti zitarekodiwa katika historia ya kazi.",
                  )}
                </p>
                <div className="ks-confirm-actions">
                  <button
                    className="ks-quiet-action"
                    onClick={() => setStep("assign")}
                    disabled={action.isPending}
                  >
                    {t("Back", "Rudi")}
                  </button>
                  <button
                    className="ks-button"
                    disabled={action.isPending}
                    onClick={() =>
                      run({
                        action: "assign",
                        assigned_to: person,
                        estimate_tzs: Number(estimate),
                        due_at: new Date(due + ":00+03:00").toISOString(),
                      })
                    }
                  >
                    {action.isPending
                      ? t("Saving…", "Inahifadhi…")
                      : t("Confirm assignment", "Thibitisha makabidhiano")}
                  </button>
                </div>
              </section>
            )}
            {step === "extra" && (
              <section className="ks-confirm-card">
                <span className="ks-confirm-icon">
                  <Icon name="wallet" size={26} />
                </span>
                <h3>
                  {t("Approve", "Idhinisha")}{" "}
                  {money(ticket.requested_extra_tzs)} {t("extra?", "zaidi?")}
                </h3>
                <p>{ticket.extra_reason}</p>
                <dl>
                  <div>
                    <dt>{t("Original approval", "Idhini ya awali")}</dt>
                    <dd>{money(ticket.approved_tzs)}</dd>
                  </div>
                  <div>
                    <dt>{t("Additional amount", "Kiasi cha ziada")}</dt>
                    <dd>{money(ticket.requested_extra_tzs)}</dd>
                  </div>
                  <div className="ks-cost-total">
                    <dt>{t("New approved total", "Jumla mpya")}</dt>
                    <dd>
                      {money(
                        Number(ticket.approved_tzs) +
                          Number(ticket.requested_extra_tzs),
                      )}
                    </dd>
                  </div>
                </dl>
                <p className="ks-hint">
                  {t(
                    "This approves a work budget. It does not transfer money.",
                    "Hii inaidhinisha bajeti ya kazi. Haitumi fedha.",
                  )}
                </p>
                <div className="ks-confirm-actions">
                  <button
                    className="ks-quiet-action"
                    disabled={action.isPending}
                    onClick={() => run({ action: "decline_extra" })}
                  >
                    {t("Decline", "Kataa")}
                  </button>
                  <button
                    className="ks-button"
                    disabled={action.isPending}
                    onClick={() => run({ action: "approve_extra" })}
                  >
                    {action.isPending
                      ? t("Saving…", "Inahifadhi…")
                      : t("Approve extra cost", "Idhinisha gharama")}
                  </button>
                </div>
              </section>
            )}
            {step === "request" && (
              <form
                className="ks-confirm-card ks-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  run({
                    action: "request_extra",
                    amount_tzs: Number(extra),
                    reason,
                  });
                }}
              >
                <label>
                  {t("Additional amount (TZS)", "Kiasi cha ziada (TZS)")}
                  <input
                    required
                    type="number"
                    min="1"
                    step="1"
                    value={extra}
                    onChange={(e) => setExtra(e.target.value)}
                  />
                </label>
                <label>
                  {t("Why is it needed?", "Kwa nini inahitajika?")}
                  <textarea
                    required
                    minLength={3}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <button className="ks-button" disabled={action.isPending}>
                  {t("Save cost request", "Hifadhi ombi la gharama")}
                </button>
              </form>
            )}
          </div>
        )
      )}
    </WorkspaceDialog>
  );
}
