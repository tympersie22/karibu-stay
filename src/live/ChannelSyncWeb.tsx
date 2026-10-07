import { ChannelPaymentsWeb } from "./ChannelPaymentsWeb";
import { useState } from "react";
import { useAuth } from "@clerk/expo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { WorkspaceIcon as Icon } from "./WorkspaceIcon";

type Job = {
  id: string;
  kind: string;
  status: string;
  attempts: number;
  error_code: string | null;
  task_ids: string[];
  created_at: string;
  completed_at: string | null;
  available_at: string;
};
type Booking = {
  id: string;
  reference: string;
  channel: string;
  state: string;
  issue: string | null;
  updated_at: string;
  payload: {
    currency: string;
    amount: string;
    payment_collect: string;
    customer: { name: string };
    rooms: { arrival: string; departure: string }[];
  };
};
type Thread = {
  id: string;
  title: string;
  provider: string;
  is_closed: boolean;
  last_message_at: string | null;
};
type SyncState = {
  enabled: boolean;
  last_ari_at?: string | null;
  waiting_count?: number;
  attention_count?: number;
  environment: string;
  certified: boolean;
  webhook_ready: boolean;
  last_webhook_at: string | null;
  last_feed_at: string | null;
  messages_enabled: boolean;
  payments_enabled: boolean;
  jobs: Job[];
  bookings: Booking[];
  threads: Thread[];
};
type Message = {
  id: string;
  direction: string;
  body: string;
  status: string;
  created_at: string;
};
export function ChannelSyncWeb({
  base,
  propertyId,
  locale,
}: {
  base: string;
  propertyId: string;
  locale: "en" | "sw";
}) {
  const { getToken } = useAuth(),
    qc = useQueryClient();
  const t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const [view, setView] = useState<"sync" | "bookings" | "inbox" | "payments">(
    "sync",
  );
  const [filter, setFilter] = useState("all"),
    [search, setSearch] = useState(""),
    [selectedThread, setSelectedThread] = useState<string | null>(null),
    [draft, setDraft] = useState("");
  const [messageKey, setMessageKey] = useState(() => crypto.randomUUID());
  const query = useQuery({
    queryKey: ["channel-sync", propertyId],
    queryFn: () => api<SyncState>(getToken, `${base}/channel-sync`),
    refetchInterval: 15000,
  });
  const messages = useQuery({
    queryKey: ["channel-messages", propertyId, selectedThread],
    queryFn: () =>
      api<{ messages: Message[] }>(
        getToken,
        `${base}/channel-sync/messages/${selectedThread}`,
      ),
    enabled: !!selectedThread && view === "inbox",
    refetchInterval: 15000,
  });
  const mutation = useMutation({
    mutationFn: ({
      action,
      body = {},
    }: {
      action: string;
      body?: Record<string, unknown>;
    }) =>
      api(getToken, `${base}/channel-sync/${action}`, {
        method: "POST",
        body,
        requestKey: action.startsWith("messages/") ? messageKey : undefined,
      }),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: ["channel-sync", propertyId] });
      void qc.invalidateQueries({ queryKey: ["channel-messages", propertyId] });
      if (variables.action.startsWith("messages/")) {
        setDraft("");
        setMessageKey(crypto.randomUUID());
      }
    },
  });
  const s = query.data;
  const stamp = (v: string | null) =>
    v
      ? new Intl.DateTimeFormat(locale === "sw" ? "sw-TZ" : "en-GB", {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(new Date(v))
      : t("Not yet", "Bado");
  const label = (status: string) =>
    ({
      queued: t("Waiting", "Inasubiri"),
      running: t("Sending", "Inatuma"),
      succeeded: t("Accepted by Channex", "Imepokelewa na Channex"),
      failed: t("Needs attention", "Inahitaji ukaguzi"),
      uncertain: t("Delivery unconfirmed", "Uwasilishaji haujathibitishwa"),
      imported: t("In your reservations", "Ipo kwenye nafasi"),
      needs_attention: t("Needs attention", "Inahitaji ukaguzi"),
      cancelled: t("Cancelled", "Imeghairiwa"),
      received: t("Received", "Imepokelewa"),
      sent: t("Sent", "Imetumwa"),
    })[status] || status;
  const kind = (k: string) =>
    ({
      availability: t("Availability", "Upatikanaji"),
      restrictions: t("Rates & restrictions", "Bei na masharti"),
      feed: t("Booking intake", "Upokeaji wa nafasi"),
      messages: t("Inbox refresh", "Kusasisha ujumbe"),
      send_message: t("Guest message", "Ujumbe wa mgeni"),
    })[k] || k;
  const issue = (code: string | null) =>
    ({
      booking_mapping_required: t(
        "Map this room and rate, then retry import.",
        "Unganisha chumba na bei, kisha jaribu tena.",
      ),
      booking_room_conflict: t(
        "No free room matches this booking. Review overlapping stays or room blocks.",
        "Hakuna chumba wazi kinacholingana. Kagua nafasi na vizuizi.",
      ),
      booking_currency_review: t(
        "The booking currency needs an approved accounting conversion before import.",
        "Sarafu ya nafasi inahitaji ubadilishaji uliothibitishwa kabla ya kuingiza.",
      ),
      booking_folio_review: t(
        "This stay has financial entries. Review the change before reallocating.",
        "Nafasi ina miamala. Kagua mabadiliko kabla ya kupanga upya.",
      ),
      booking_inhouse_review: t(
        "The guest has checked in or departed. Review this revision with reception.",
        "Mgeni ameingia au ameondoka. Kagua mabadiliko na mapokezi.",
      ),
      booking_amount_review: t(
        "The channel total needs a review of nightly charges, taxes or extras.",
        "Jumla inahitaji ukaguzi wa bei za usiku, kodi au huduma.",
      ),
      cancellation_folio_review: t(
        "Room released. Review cancellation fees and any money owed separately.",
        "Chumba kiko wazi. Kagua ada za kughairi na fedha zinazodaiwa.",
      ),
      provider_rate_limited: t(
        "Channex asked us to slow down. A retry is scheduled.",
        "Channex imeomba tupunguze kasi. Jaribio lingine limepangwa.",
      ),
      provider_access_denied: t(
        "Provider access was denied. Check the server connection.",
        "Mtoa huduma amekataa ufikiaji. Kagua muunganisho wa seva.",
      ),
      provider_partial_rejection: t(
        "Channex rejected part of this update. Review mappings and rates before retrying.",
        "Channex imekataa sehemu ya sasisho. Kagua miunganisho na bei.",
      ),
      worker_interrupted: t(
        "Delivery was interrupted by a restart.",
        "Uwasilishaji ulikatishwa na kuwashwa upya.",
      ),
    })[code || ""] ||
    t(
      "Review this item before continuing.",
      "Kagua rekodi hii kabla ya kuendelea.",
    );
  if (query.isPending)
    return (
      <div className="ks-sync-loading" role="status">
        {t("Opening your channel desk…", "Tunafungua dawati la njia…")}
      </div>
    );
  if (query.error)
    return (
      <div className="ks-panel">
        <p role="alert">{query.error.message}</p>
        <button className="ks-button" onClick={() => void query.refetch()}>
          {t("Try again", "Jaribu tena")}
        </button>
      </div>
    );
  if (!s) return null;
  const waiting =
    s.waiting_count ??
    s.jobs.filter((j) => ["queued", "running"].includes(j.status)).length;
  const attention =
    s.attention_count ??
    s.bookings.filter((b) => b.state === "needs_attention").length;
  const latest = s.jobs.find(
    (j) =>
      j.status === "succeeded" &&
      ["availability", "restrictions"].includes(j.kind),
  );
  const booked = s.bookings.filter(
    (b) =>
      (filter === "all" || b.state === filter) &&
      `${b.reference} ${b.payload.customer.name} ${b.channel}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const threads = s.threads.filter((th) =>
    `${th.title} ${th.provider}`.toLowerCase().includes(search.toLowerCase()),
  );
  const thread = s.threads.find((th) => th.id === selectedThread);
  return (
    <section className="ks-sync">
      <header className="ks-sync-head">
        <div>
          <span className="ks-eyebrow">
            {t("CHANNEL DESK", "DAWATI LA NJIA")}
          </span>
          <h2>
            {t(
              "Everything moving. Nothing missed.",
              "Kila jambo linaenda. Hakuna linalopitwa.",
            )}
          </h2>
          <p>
            {s.environment === "staging"
              ? t(
                  "Connected to the Channex test property. OTA activation follows certification.",
                  "Imeunganishwa na hoteli ya majaribio ya Channex. OTA itawashwa baada ya uthibitisho.",
                )
              : t(
                  "Availability, incoming stays and guest conversations in one place.",
                  "Upatikanaji, nafasi mpya na mazungumzo ya wageni sehemu moja.",
                )}
          </p>
        </div>
        <span className="ks-sync-badge" data-active={s.enabled}>
          {s.enabled
            ? t("Sync enabled", "Usawazishaji umewashwa")
            : t("Sync paused", "Usawazishaji umesitishwa")}
        </span>
      </header>
      <nav
        className="ks-sync-segments"
        aria-label={t("Channel desk views", "Sehemu za dawati")}
      >
        {(["sync", "bookings", "inbox", "payments"] as const).map((key) => (
          <button
            key={key}
            aria-pressed={view === key}
            onClick={() => {
              setView(key);
              setSearch("");
              mutation.reset();
            }}
          >
            {key === "sync"
              ? t("Sync health", "Hali ya usawazishaji")
              : key === "bookings"
                ? t("Incoming stays", "Nafasi zinazoingia")
                : key === "inbox"
                  ? t("Guest inbox", "Ujumbe wa wageni")
                  : t("Payments", "Malipo")}
            {key === "bookings" && attention > 0 ? (
              <span>{attention}</span>
            ) : null}
          </button>
        ))}
      </nav>
      {mutation.error ? (
        <p className="ks-error-text" role="alert">
          {mutation.error.message}
        </p>
      ) : null}
      {mutation.isSuccess ? (
        <p className="ks-feedback" role="status">
          {t(
            "Request saved. Status updates automatically.",
            "Ombi limehifadhiwa. Hali itasasishwa yenyewe.",
          )}
        </p>
      ) : null}
      {view === "sync" ? (
        <>
          <div className="ks-sync-summary">
            <div>
              <span>
                {t("Last update accepted", "Sasisho la mwisho lililopokelewa")}
              </span>
              <strong>
                {stamp(s.last_ari_at ?? latest?.completed_at ?? null)}
              </strong>
            </div>
            <div>
              <span>{t("Booking feed checked", "Nafasi zimekaguliwa")}</span>
              <strong>{stamp(s.last_feed_at)}</strong>
            </div>
            <div>
              <span>{t("In the queue", "Kwenye foleni")}</span>
              <strong>
                {waiting}
                <small>{t(" updates", " masasisho")}</small>
              </strong>
            </div>
          </div>
          <div className="ks-sync-controls">
            <div>
              <h3>
                {t("Automatic delivery", "Uwasilishaji wa moja kwa moja")}
              </h3>
              <p>
                {t(
                  "Hotel changes enter a durable queue. Temporary failures retry automatically.",
                  "Mabadiliko ya hoteli huwekwa kwenye foleni ya kudumu. Hitilafu za muda hujaribiwa tena.",
                )}
              </p>
            </div>
            <button
              className="ks-button"
              disabled={mutation.isPending}
              onClick={() =>
                mutation.mutate({
                  action: "enable",
                  body: { enabled: !s.enabled },
                })
              }
            >
              {s.enabled
                ? t("Pause sync", "Sitisha usawazishaji")
                : s.environment === "staging"
                  ? t("Enable test sync", "Washa usawazishaji wa majaribio")
                  : t("Enable sync", "Washa usawazishaji")}
            </button>
          </div>
          <div className="ks-sync-controls">
            <div>
              <h3>
                {t("Instant booking alerts", "Arifa za nafasi papo hapo")}
              </h3>
              <p>
                {s.webhook_ready
                  ? t(
                      "Webhook registered. Last signal: ",
                      "Webhook imesajiliwa. Ishara ya mwisho: ",
                    ) + stamp(s.last_webhook_at)
                  : t(
                      "Register the secure callback after the server connection is configured.",
                      "Sajili njia salama ya arifa baada ya muunganisho wa seva kuwekwa.",
                    )}
              </p>
            </div>
            <button
              className="ks-button ks-button-secondary"
              disabled={mutation.isPending || s.webhook_ready}
              onClick={() => mutation.mutate({ action: "webhook" })}
            >
              {s.webhook_ready
                ? t("Registered", "Imesajiliwa")
                : t("Register webhook", "Sajili webhook")}
            </button>
          </div>
          <div className="ks-sync-toolbar">
            <h3>{t("Delivery history", "Historia ya uwasilishaji")}</h3>
            <div>
              <button
                className="ks-text-button"
                disabled={!s.enabled || mutation.isPending}
                onClick={() => mutation.mutate({ action: "pull" })}
              >
                {t("Check new bookings", "Kagua nafasi mpya")}
              </button>
              <button
                className="ks-button ks-button-secondary"
                disabled={!s.enabled || mutation.isPending}
                onClick={() => mutation.mutate({ action: "full" })}
              >
                {t("Send 500-day update", "Tuma sasisho la siku 500")}
              </button>
            </div>
          </div>
          {!s.jobs.length ? (
            <div className="ks-sync-empty">
              <Icon name="globe" />
              <h3>
                {t(
                  "Your first update starts here",
                  "Sasisho lako la kwanza linaanzia hapa",
                )}
              </h3>
              <p>
                {t(
                  "Complete room mappings, then enable synchronization. Each delivery will appear here with its result.",
                  "Kamilisha miunganisho ya vyumba, kisha washa usawazishaji. Matokeo ya kila uwasilishaji yataonekana hapa.",
                )}
              </p>
            </div>
          ) : (
            <div className="ks-sync-jobs">
              {s.jobs.map((j) => (
                <details className="ks-sync-job" key={j.id}>
                  <summary>
                    <span className="ks-sync-dot" data-state={j.status} />
                    <div>
                      <strong>{kind(j.kind)}</strong>
                      <small>{stamp(j.created_at)}</small>
                    </div>
                    <span className="ks-sync-result">
                      {j.status === "succeeded" &&
                      ["feed", "messages"].includes(j.kind)
                        ? t("Completed", "Imekamilika")
                        : label(j.status)}
                    </span>
                  </summary>
                  <div className="ks-sync-job-detail">
                    <p>
                      {t("Attempts", "Majaribio")}: {j.attempts}
                    </p>
                    {j.error_code ? <p>{issue(j.error_code)}</p> : null}
                    {j.status === "queued" ? (
                      <p>
                        {t("Scheduled", "Imepangwa")}: {stamp(j.available_at)}
                      </p>
                    ) : null}
                    {j.task_ids.length ? (
                      <p>
                        {t("Provider receipt", "Risiti ya mtoa huduma")}:{" "}
                        <code>{j.task_ids.join(", ")}</code>
                      </p>
                    ) : null}
                    {j.status === "failed" && j.kind !== "send_message" ? (
                      <button
                        className="ks-button ks-button-secondary"
                        disabled={mutation.isPending || !s.enabled}
                        onClick={() =>
                          mutation.mutate({
                            action: "retry",
                            body: { job_id: j.id },
                          })
                        }
                      >
                        {t("Retry delivery", "Jaribu kuwasilisha tena")}
                      </button>
                    ) : null}
                    {j.status === "uncertain" ? (
                      <p>
                        {t(
                          "Check Channex before sending again to avoid a duplicate.",
                          "Kagua Channex kabla ya kutuma tena ili kuepuka kurudia.",
                        )}
                      </p>
                    ) : null}
                  </div>
                </details>
              ))}
            </div>
          )}
        </>
      ) : null}
      {view === "bookings" ? (
        <>
          <div className="ks-sync-toolbar">
            <input
              aria-label={t("Search incoming stays", "Tafuta nafasi")}
              placeholder={t(
                "Guest, reference or channel",
                "Mgeni, kumbukumbu au njia",
              )}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label={t("Booking status", "Hali ya nafasi")}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">{t("All statuses", "Hali zote")}</option>
              <option value="needs_attention">
                {t("Needs attention", "Inahitaji ukaguzi")}
              </option>
              <option value="imported">{t("Imported", "Zimeingizwa")}</option>
              <option value="cancelled">
                {t("Cancelled", "Zimeghairiwa")}
              </option>
            </select>
          </div>
          {attention > 0 ? (
            <p className="ks-sync-notice">
              {t(
                "Sales are held closed while incoming bookings need review. Resolve them here before reopening availability.",
                "Mauzo yamesitishwa wakati nafasi zinahitaji ukaguzi. Zitatue hapa kabla ya kufungua upatikanaji.",
              )}
            </p>
          ) : null}
          {!booked.length ? (
            <div className="ks-sync-empty">
              <Icon name="calendar" />
              <h3>
                {t("A clear arrivals desk", "Dawati la wageni liko wazi")}
              </h3>
              <p>
                {t(
                  "New bookings, changes and cancellations will appear here as they arrive from Channex.",
                  "Nafasi mpya, mabadiliko na kughairi vitaonekana hapa vinapofika kutoka Channex.",
                )}
              </p>
            </div>
          ) : (
            booked.map((b) => (
              <details key={b.id} className="ks-sync-booking">
                <summary>
                  <div>
                    <strong>{b.payload.customer.name}</strong>
                    <small>
                      {b.channel} · {b.reference}
                    </small>
                  </div>
                  <span className="ks-sync-result">{label(b.state)}</span>
                </summary>
                <div className="ks-sync-job-detail">
                  <p>
                    {b.payload.rooms
                      .map((r) => `${r.arrival} → ${r.departure}`)
                      .join(" · ")}
                  </p>
                  <p>
                    {new Intl.NumberFormat(
                      locale === "sw" ? "sw-TZ" : "en-GB",
                      {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      },
                    ).format(Number(b.payload.amount))}{" "}
                    {b.payload.currency} ·{" "}
                    {b.payload.payment_collect === "ota"
                      ? t(
                          "Collected by OTA — payout needs reconciliation",
                          "Imekusanywa na OTA — malipo yanahitaji uhakiki",
                        )
                      : t(
                          "Property collection — payment not confirmed",
                          "Hoteli ikusanye — malipo hayajathibitishwa",
                        )}
                  </p>
                  {b.issue ? <p>{issue(b.issue)}</p> : null}
                  {b.state === "needs_attention" ? (
                    <button
                      className="ks-button ks-button-secondary"
                      disabled={mutation.isPending}
                      onClick={() =>
                        mutation.mutate({
                          action: "resolve",
                          body: { booking_id: b.id },
                        })
                      }
                    >
                      {t(
                        "Retry import after review",
                        "Jaribu kuingiza baada ya ukaguzi",
                      )}
                    </button>
                  ) : null}
                </div>
              </details>
            ))
          )}
        </>
      ) : null}
      {view === "payments" ? (
        <ChannelPaymentsWeb
          base={base}
          propertyId={propertyId}
          locale={locale}
          bookings={s.bookings}
        />
      ) : null}
      {view === "inbox" ? (
        <>
          {!s.messages_enabled ? (
            <div className="ks-sync-empty">
              <Icon name="inbox" />
              <h3>
                {t("One inbox, every guest", "Kikasha kimoja, kila mgeni")}
              </h3>
              <p>
                {t(
                  "The inbox is ready. Activate the Channex Messages app and approve its plan before connecting guest conversations.",
                  "Kikasha kiko tayari. Washa programu ya Messages ya Channex na uthibitishe mpango wake kabla ya kuunganisha mazungumzo.",
                )}
              </p>
              <a
                href="https://staging.channex.io/applications"
                target="_blank"
                rel="noreferrer"
              >
                {t("View Channex applications", "Tazama programu za Channex")}
              </a>
            </div>
          ) : (
            <div className="ks-sync-inbox">
              <aside>
                <input
                  aria-label={t("Search conversations", "Tafuta mazungumzo")}
                  placeholder={t("Search conversations", "Tafuta mazungumzo")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {threads.map((th) => (
                  <button
                    key={th.id}
                    className="ks-sync-thread"
                    aria-pressed={selectedThread === th.id}
                    onClick={() => {
                      setSelectedThread(th.id);
                      setDraft("");
                      setMessageKey(crypto.randomUUID());
                    }}
                  >
                    <strong>{th.title}</strong>
                    <small>
                      {th.provider} · {stamp(th.last_message_at)}
                    </small>
                  </button>
                ))}
                {!threads.length ? (
                  <p>{t("No conversations yet.", "Hakuna mazungumzo bado.")}</p>
                ) : null}
              </aside>
              <div>
                {thread ? (
                  <>
                    <h3>{thread.title}</h3>
                    {messages.isPending ? (
                      <p role="status">
                        {t("Loading messages…", "Tunapakia ujumbe…")}
                      </p>
                    ) : null}
                    {messages.error ? (
                      <p role="alert">{messages.error.message}</p>
                    ) : null}
                    <div className="ks-sync-messages">
                      {messages.data?.messages.map((m) => (
                        <div
                          key={m.id}
                          className="ks-sync-message"
                          data-direction={m.direction}
                        >
                          <p>{m.body}</p>
                          <small>
                            {stamp(m.created_at)} · {label(m.status)}
                          </small>
                        </div>
                      ))}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        mutation.mutate({
                          action: `messages/${thread.id}`,
                          body: { message: draft },
                        });
                      }}
                    >
                      <label>
                        {t("Reply to guest", "Jibu mgeni")}
                        <textarea
                          value={draft}
                          onChange={(e) => {
                            setDraft(e.target.value);
                            setMessageKey(crypto.randomUUID());
                          }}
                          maxLength={5000}
                          required
                          disabled={thread.is_closed}
                        />
                      </label>
                      <button
                        className="ks-button"
                        disabled={
                          mutation.isPending ||
                          thread.is_closed ||
                          !draft.trim()
                        }
                      >
                        {mutation.isPending
                          ? t("Sending…", "Inatuma…")
                          : t("Send reply", "Tuma jibu")}
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="ks-sync-empty">
                    <h3>{t("Choose a conversation", "Chagua mazungumzo")}</h3>
                    <p>
                      {t(
                        "Guest messages stay together with their booking channel.",
                        "Ujumbe wa wageni unabaki pamoja na njia yao ya nafasi.",
                      )}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
