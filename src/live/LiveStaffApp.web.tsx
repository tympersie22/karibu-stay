import { useRef, useState } from "react";
import { Navigator, Slot, Stack } from "expo-router";
import { ClerkProvider, useAuth, useClerk } from "@clerk/expo";
import { SignIn, SignUp } from "@clerk/expo/web";
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useHotel } from "@/lib/store";
import {
  api,
  propertyPath,
  type FolioEntry,
  type Property,
  type Reservation,
  type Room,
} from "./api";
import { OperationsWeb } from "./OperationsWeb";
import { ChannelsWeb } from "./ChannelsWeb";
import { DashboardWeb, type OperationSection } from "./DashboardWeb";
import { WorkOrderWeb } from "./WorkOrderWeb";
import { TasksWeb, TeamWeb, type Tasks } from "./TeamWeb";
import { WorkspaceIcon as Icon, type IconName } from "./WorkspaceIcon";
import { BrandLoader, BrandLockup } from "./BrandMark";
import {
  CurrencyControl,
  DisplayCurrencyProvider,
  useDisplayMoney,
  useCurrencyPreferences,
} from "./DisplayCurrency";
import {
  formatTzs,
  formatCurrencyAmount,
  settlementPreview,
  validRateInput,
  type DisplayCurrency,
} from "./currency";
import { RecordCurrencyFields } from "./RecordCurrencyFields";
import { useWorkspaceNavigation } from "./useWorkspaceNavigation";
import "./staff-web.css";
import "./workspace.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 10_000, refetchInterval: 30_000 },
  },
});
const swahiliSignIn = {
  locale: "sw-TZ",
  formButtonPrimary: "Endelea",
  formButtonPrimary__verify: "Thibitisha",
  formFieldLabel__emailAddress: "Barua pepe",
  formFieldLabel__password: "Nenosiri",
  formFieldInputPlaceholder__emailAddress: "Weka barua pepe yako",
  formFieldInputPlaceholder__password: "Weka nenosiri lako",
  signIn: {
    start: {
      title: "Ingia kwenye {{applicationName}}",
      subtitle: "Karibu tena. Ingia ili uendelee.",
    },
    emailCode: {
      title: "Angalia barua pepe yako",
      formTitle: "Msimbo wa uthibitishaji",
      subtitle: "ili kuendelea kwenye {{applicationName}}",
      resendButton: "Hujapokea msimbo? Tuma tena",
    },
  },
};
const key = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Dar_es_Salaam" }).format(
    new Date(),
  );
const plusDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
type Page =
  | "today"
  | "reservations"
  | "rooms"
  | "finance"
  | "operations"
  | "team"
  | "tasks";
type Action = {
  path: string;
  method: "POST" | "PATCH";
  body?: unknown;
  requestKey?: string;
};
const newKey = () => globalThis.crypto.randomUUID();

export function LiveStaffRoot() {
  const locale = useHotel((s) => s.locale);
  if (!key) return null;
  return (
    <ClerkProvider
      publishableKey={key}
      localization={locale === "sw" ? swahiliSignIn : undefined}
    >
      <QueryClientProvider client={queryClient}>
        <StaffSession />
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function StaffSession() {
  const { userId } = useAuth();
  return (
    <DisplayCurrencyProvider
      key={userId ?? "signed-out"}
      userKey={userId ?? "signed-out"}
    >
      <Navigator initialRouteName="index">
        <Navigator.Screen name="index" />
        <Navigator.Screen name="workspace" />
        <Stack.Protected guard={false}>
          {[
            "(tabs)",
            "welcome",
            "stay/[id]",
            "room/[id]",
            "flows",
            "property",
            "plans",
            "website",
            "insights",
          ].map((name) => (
            <Navigator.Screen key={name} name={name} />
          ))}
        </Stack.Protected>
        <Slot />
        <StaffWeb />
      </Navigator>
    </DisplayCurrencyProvider>
  );
}

function StaffWeb() {
  const locale = useHotel((s) => s.locale);
  const theme = useHotel((s) => s.theme);
  const [search, setSearch] = useState("");
  const contentRef = useRef<HTMLElement>(null);
  const {
    page,
    setPage,
    operationSection,
    setOperationSection,
    workOrderId,
    setWorkOrderId,
    selectedId,
    setSelectedId,
    newBooking,
    setNewBooking,
    newRoom,
    setNewRoom,
    editingRoomId,
    setEditingRoomId,
    openDocumentId,
    setOpenDocumentId,
    back,
  } = useWorkspaceNavigation(contentRef);
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const { signOut } = useClerk();
  const qc = useQueryClient();
  const tr = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const money = useDisplayMoney(locale);
  const ledgerMoney = (value: string | number) => formatTzs(value, locale);
  const currencyPreferences = useCurrencyPreferences();
  const defaultRate = (currency: DisplayCurrency) =>
    currency === "TZS"
      ? "1"
      : (currencyPreferences.rates[currency]?.tzsPerUnit.toFixed(6) ?? "");
  const date = (value: string) =>
    new Intl.DateTimeFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(`${value.slice(0, 10)}T12:00:00Z`));
  const [reservationQuery, setReservationQuery] = useState("");
  const [reservationStatus, setReservationStatus] = useState("all");
  const [reservationSort, setReservationSort] = useState("arrival");
  const [roomQuery, setRoomQuery] = useState("");
  const [roomStatus, setRoomStatus] = useState("all");
  const [roomSort, setRoomSort] = useState("number");
  const [propertyId, setPropertyId] = useState("");
  const [feedback, setFeedback] = useState<{
    message: string;
    error?: boolean;
  } | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [roomId, setRoomId] = useState("");
  const [ratePlanId, setRatePlanId] = useState("");
  const [arrival, setArrival] = useState(today());
  const [departure, setDeparture] = useState(plusDays(today(), 1));
  const [adults, setAdults] = useState("2");
  const [roomNumber, setRoomNumber] = useState("");
  const [roomType, setRoomType] = useState("");
  const [roomRate, setRoomRate] = useState("");
  const [roomBlocked, setRoomBlocked] = useState(true);
  const [editRoomNumber, setEditRoomNumber] = useState("");
  const [editRoomType, setEditRoomType] = useState("");
  const [editRoomRate, setEditRoomRate] = useState("");
  const [paymentCurrency, setPaymentCurrency] =
    useState<DisplayCurrency>("TZS");
  const [paymentRate, setPaymentRate] = useState("");
  const [documentCurrency, setDocumentCurrency] =
    useState<DisplayCurrency>("TZS");
  const [documentRate, setDocumentRate] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const paymentTzs = settlementPreview(
    paymentAmount,
    paymentCurrency,
    paymentRate,
  );
  const documentRateValid =
    documentCurrency === "TZS" || validRateInput(documentRate);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paymentReference, setPaymentReference] = useState("");
  const [refundPaymentId, setRefundPaymentId] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundReference, setRefundReference] = useState("");
  const bookingAttempt = useRef<{ body: string; key: string } | null>(null);
  const paymentAttempt = useRef<{ body: string; key: string } | null>(null);
  const refundAttempt = useRef<{ body: string; key: string } | null>(null);
  const documentAttempt = useRef<{ body: string; key: string } | null>(null);
  const me = useQuery({
    queryKey: ["web-me", userId],
    queryFn: () =>
      api<{ properties: Property[]; features?: { multi_currency?: boolean } }>(
        getToken,
        "/v1/me",
      ),
    enabled: !!isSignedIn,
  });
  const property =
    me.data?.properties.find((item) => item.id === propertyId) ??
    me.data?.properties[0];
  const base = property ? propertyPath(property.id) : "";
  const multiCurrencyReady = me.data?.features?.multi_currency === true;
  const canDesk =
    !!property && ["owner", "manager", "front_desk"].includes(property.role);
  const canManage = !!property && ["owner", "manager"].includes(property.role);
  const canFinance =
    !!property && ["owner", "manager", "finance"].includes(property.role);
  const canHousekeep =
    !!property && ["owner", "manager", "housekeeping"].includes(property.role);
  const canViewGuests =
    !!property &&
    ["owner", "manager", "front_desk", "finance"].includes(property.role);
  const tasks = useQuery({
    queryKey: ["my-tasks", property?.id],
    queryFn: () => api<Tasks>(getToken, `${base}/tasks`),
    enabled: !!property,
  });
  const rooms = useQuery({
    queryKey: ["web-rooms", property?.id],
    queryFn: () => api<{ rooms: Room[] }>(getToken, `${base}/rooms`),
    enabled: !!property && property.role !== "maintenance",
  });
  const bookingRates = useQuery({
    queryKey: ["web-booking-rates", property?.id],
    queryFn: () =>
      api<{
        plans: {
          id: string;
          name: string;
          room_type: string;
          nightly_rate_tzs: string;
          active: boolean;
        }[];
      }>(getToken, `${base}/rates`),
    enabled: canDesk && newBooking,
  });
  const bookingQuote = useQuery({
    queryKey: [
      "web-booking-quote",
      property?.id,
      roomId,
      arrival,
      departure,
      ratePlanId,
    ],
    queryFn: () =>
      api<{ quote: { total_tzs: number; nights: number } }>(
        getToken,
        `${base}/quote?room_id=${roomId}&arrival=${arrival}&departure=${departure}${ratePlanId ? `&rate_plan_id=${ratePlanId}` : ""}`,
      ),
    enabled: canDesk && newBooking && !!roomId && departure > arrival,
    retry: false,
  });
  const stays = useQuery({
    queryKey: ["web-stays", property?.id],
    queryFn: () =>
      api<{ reservations: Reservation[] }>(
        getToken,
        `${base}/reservations?from=${plusDays(today(), -7)}&to=${plusDays(today(), 90)}`,
      ),
    enabled: canViewGuests,
  });
  const folio = useQuery({
    queryKey: ["web-folio", property?.id, selectedId],
    queryFn: () =>
      api<{ entries: FolioEntry[] }>(
        getToken,
        `${base}/reservations/${selectedId}/folio`,
      ),
    enabled: canViewGuests && !!selectedId,
  });
  const documents = useQuery({
    queryKey: ["web-docs", property?.id, selectedId],
    queryFn: () =>
      api<{
        documents: {
          id: string;
          kind: string;
          document_number: string;
          locale: string;
          snapshot: {
            property_name: string;
            balance_tzs: string;
            reservation: {
              guest_name: string;
              arrival: string;
              departure: string;
            };
            entries: (FolioEntry & { amount_document?: string })[];
            notice: string;
            currency?: DisplayCurrency;
            tzs_per_unit?: string;
            balance_document?: string;
          };
        }[];
      }>(getToken, `${base}/reservations/${selectedId}/documents`),
    enabled: canViewGuests && !!selectedId,
  });
  const refundPayment = folio.data?.entries.find(
    (entry) => entry.id === refundPaymentId,
  );
  const refundCurrency = refundPayment?.settlement_currency ?? "TZS";
  const refundTzs = settlementPreview(
    refundAmount,
    refundCurrency,
    refundPayment?.tzs_per_unit ?? "1",
  );
  const refundAvailable = Number(
    refundPayment?.remaining_refundable_amount ??
      -Number(refundPayment?.original_amount ?? refundPayment?.amount_tzs ?? 0),
  );
  const mutation = useMutation({
    mutationFn: (input: Action) => api(getToken, input.path, input),
    onSuccess: () => {
      setFeedback({
        message: tr(
          "Saved. Your team can see the update.",
          "Imehifadhiwa. Timu yako inaweza kuona mabadiliko.",
        ),
      });
      void qc.invalidateQueries({ queryKey: ["web-rooms", property?.id] });
      void qc.invalidateQueries({ queryKey: ["workspace", property?.id] });
      void qc.invalidateQueries({ queryKey: ["web-me"] });
      void qc.invalidateQueries({ queryKey: ["web-stays", property?.id] });
      void qc.invalidateQueries({ queryKey: ["web-folio", property?.id] });
      void qc.invalidateQueries({ queryKey: ["web-docs", property?.id] });
    },
    onError: (error) =>
      setFeedback({
        message:
          error instanceof Error
            ? error.message
            : tr("The update failed.", "Mabadiliko hayakufanikiwa."),
        error: true,
      }),
  });
  const run = (input: Action, done?: () => void) => {
    setFeedback(null);
    mutation.mutate(input, { onSuccess: done });
  };
  const signOutNow = async () => {
    await signOut();
    qc.clear();
    setSelectedId("");
    setPropertyId("");
  };
  const items = stays.data?.reservations ?? [];
  const roomItems = rooms.data?.rooms ?? [];
  const filteredReservations = items
    .filter((item) => {
      const query = reservationQuery.trim().toLowerCase();
      const matchesQuery =
        !query ||
        `${item.guest_name} ${item.room_number} ${item.guest_email ?? ""} ${item.status}`
          .toLowerCase()
          .includes(query);
      return (
        matchesQuery &&
        (reservationStatus === "all" || item.status === reservationStatus)
      );
    })
    .sort((a, b) => {
      if (reservationSort === "guest")
        return a.guest_name.localeCompare(b.guest_name);
      if (reservationSort === "room")
        return a.room_number.localeCompare(b.room_number, undefined, {
          numeric: true,
        });
      return a.arrival.localeCompare(b.arrival);
    });
  const filteredRooms = roomItems
    .filter((room) => {
      const query = roomQuery.trim().toLowerCase();
      const blocked = !!(room.blocked_reason || room.maintenance_open);
      const currentStatus = blocked ? "blocked" : room.housekeeping_status;
      const matchesQuery =
        !query ||
        `${room.number} ${room.room_type}`.toLowerCase().includes(query);
      return (
        matchesQuery && (roomStatus === "all" || currentStatus === roomStatus)
      );
    })
    .sort((a, b) => {
      if (roomSort === "type") return a.room_type.localeCompare(b.room_type);
      if (roomSort === "rate")
        return Number(a.nightly_rate_tzs) - Number(b.nightly_rate_tzs);
      return a.number.localeCompare(b.number, undefined, { numeric: true });
    });
  const selected = items.find((item) => item.id === selectedId);
  const status = (value: string) =>
    ({
      reserved: tr("Reserved", "Imehifadhiwa"),
      inhouse: tr("In house", "Anaishi"),
      departed: tr("Departed", "Ameondoka"),
      cancelled: tr("Cancelled", "Imeghairiwa"),
      ready: tr("Ready", "Tayari"),
      dirty: tr("Needs cleaning", "Inahitaji usafi"),
      inspect: tr("Inspect", "Kagua"),
    })[value as Reservation["status"]] ?? value;
  const showStay = (id: string) => {
    setSelectedId(id);
    setOpenDocumentId("");
    setNewBooking(false);
    setPage("reservations");
  };
  const openOperation = (value: OperationSection) => {
    setOperationSection(value);
    setPage("operations");
    setSearch("");
  };
  const section = (title: string, subtitle?: string) => (
    <div className="ks-heading">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
    </div>
  );

  if (!isLoaded)
    return (
      <div className="ks-centered ks-opening">
        <BrandLoader
          label={tr("Opening your workspace", "Tunafungua sehemu yako ya kazi")}
        />
      </div>
    );
  if (!isSignedIn)
    return (
      <div className="ks-auth">
        <div className="ks-auth-intro">
          <div className="ks-wordmark">
            Karibu Stay<span>.</span>
          </div>
          <div className="ks-auth-copy">
            <span className="ks-eyebrow">
              {tr(
                "A calmer way to run your hotel",
                "Njia tulivu ya kusimamia hoteli",
              )}
            </span>
            <h1>
              {tr(
                "Every stay, thoughtfully managed.",
                "Kila ukaaji, unasimamiwa kwa umakini.",
              )}
            </h1>
            <p>
              {tr(
                "A single place for the front desk, rooms, and the day ahead.",
                "Sehemu moja ya mapokezi, vyumba na shughuli za leo.",
              )}
            </p>
          </div>
          <div className="ks-auth-foot">
            {tr(
              "Thoughtfully made for hospitality",
              "Imeundwa kwa ukarimu na umakini",
            )}
          </div>
        </div>
        <div className="ks-auth-form">
          <div className="ks-auth-form-inner">
            <div className="ks-language" aria-label={tr("Language", "Lugha")}>
              {(["en", "sw"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={locale === value}
                  onClick={() => useHotel.getState().setLocale(value)}
                >
                  {value === "en" ? "English" : "Kiswahili"}
                </button>
              ))}
            </div>
            <span className="ks-eyebrow">
              {tr("Staff access", "Ufikiaji wa wafanyakazi")}
            </span>
            <h2>{tr("Welcome back", "Karibu tena")}</h2>
            <p>
              {tr(
                "Sign in with your hotel account to continue.",
                "Ingia kwa akaunti yako ya hoteli ili kuendelea.",
              )}
            </p>
            <div className="ks-clerk">
              {typeof window !== "undefined" &&
              new URLSearchParams(window.location.search).has(
                "__clerk_ticket",
              ) ? (
                <SignUp routing="hash" />
              ) : (
                <SignIn routing="hash" />
              )}
            </div>
            <p className="ks-auth-note">
              {tr(
                "Access is granted by your hotel administrator.",
                "Ufikiaji unatolewa na msimamizi wa hoteli yako.",
              )}
            </p>
          </div>
        </div>
      </div>
    );
  if (me.isPending)
    return (
      <div className="ks-centered ks-opening">
        <BrandLoader
          label={tr("Preparing your properties", "Tunatayarisha hoteli zako")}
        />
      </div>
    );
  if (me.error)
    return (
      <div className="ks-centered ks-error">
        <h1>{tr("Connection problem", "Tatizo la muunganisho")}</h1>
        <p>{String(me.error)}</p>
        <button className="ks-button" onClick={() => void me.refetch()}>
          {tr("Try again", "Jaribu tena")}
        </button>
      </div>
    );
  if (!property)
    return (
      <div className="ks-centered ks-error">
        <div className="ks-wordmark">
          Karibu Stay<span>.</span>
        </div>
        <h1>{tr("Hotel access pending", "Ufikiaji wa hoteli unasubiri")}</h1>
        <p>
          {tr(
            "Your account has no hotel assignment yet. Ask your administrator for access.",
            "Akaunti yako bado haijapewa hoteli. Muombe msimamizi akupe ufikiaji.",
          )}
        </p>
        <button className="ks-button" onClick={() => void signOutNow()}>
          {tr("Sign out", "Toka")}
        </button>
      </div>
    );

  return (
    <div
      className="ks-app ks-hotel-shell"
      data-theme={theme === "dark" ? "dark" : "light"}
    >
      <aside className="ks-sidebar">
        <div className="ks-brand">
          <button
            type="button"
            className="ks-brand-home"
            aria-label={tr(
              "Reload Karibu Stay workspace",
              "Pakia upya sehemu ya kazi ya Karibu Stay",
            )}
            onClick={() => window.location.reload()}
          >
            <BrandLockup />
          </button>
          <div className="ks-brand-label">
            {tr("Hotel workspace", "Sehemu ya kazi ya hoteli")}
          </div>
        </div>
        <div className="ks-property">
          <span className="ks-property-mark">
            <Icon name="leaf" size={21} />
          </span>
          <div>
            <strong>{property.name}</strong>
            <small>
              {property.jurisdiction === "zanzibar"
                ? "Zanzibar"
                : "Tanzania Mainland"}
            </small>
          </div>
        </div>
        <nav
          aria-label={tr("Main navigation", "Urambazaji mkuu")}
          className="ks-nav"
        >
          {[
            {
              group: tr("WORKSPACE", "SEHEMU YA KAZI"),
              items: [
                {
                  label: tr("My tasks", "Kazi zangu"),
                  icon: "check",
                  page: "tasks",
                },
                ...(property.role !== "maintenance"
                  ? [
                      {
                        label: tr("Dashboard", "Muhtasari"),
                        icon: "dashboard",
                        page: "today",
                      },
                      {
                        label: tr("Reservations", "Nafasi"),
                        icon: "calendar",
                        page: "reservations",
                      },
                      {
                        label: tr("Rooms", "Vyumba"),
                        icon: "rooms",
                        page: "rooms",
                      },
                      {
                        label: tr("Work orders", "Kazi za matengenezo"),
                        icon: "tools",
                        section: "maintenance",
                      },
                    ]
                  : []),
              ],
            },
            {
              group: tr("MANAGEMENT", "USIMAMIZI"),
              items: [
                ...(canManage
                  ? [
                      {
                        label: tr("Team & access", "Timu na ufikiaji"),
                        icon: "people",
                        page: "team",
                      },
                    ]
                  : []),
                ...(canViewGuests
                  ? [
                      {
                        label: tr("Rates & availability", "Bei na upatikanaji"),
                        icon: "calendar",
                        section: "rates",
                      },
                    ]
                  : []),
                ...(canFinance
                  ? [
                      {
                        label: tr("Folio & payments", "Hesabu na malipo"),
                        icon: "wallet",
                        page: "finance",
                      },
                      {
                        label: tr("Reports", "Ripoti"),
                        icon: "chart",
                        section: "reports",
                      },
                      {
                        label: tr("Reconciliation", "Ulinganisho wa malipo"),
                        icon: "check",
                        section: "reconciliation",
                      },
                    ]
                  : []),
              ],
            },
            {
              group: tr("GROWTH", "UKUAJI"),
              items: [
                ...(canDesk
                  ? [
                      {
                        label: tr("Booking requests", "Maombi ya nafasi"),
                        icon: "inbox",
                        section: "inquiries",
                      },
                    ]
                  : []),
                ...(canManage
                  ? [
                      {
                        label: tr("Channels", "Miunganisho"),
                        icon: "globe",
                        section: "channels",
                      },
                      {
                        label: tr("Hotel website", "Tovuti ya hoteli"),
                        icon: "globe",
                        section: "website",
                      },
                      {
                        label: tr("OTA imports", "Uingizaji wa OTA"),
                        icon: "people",
                        section: "ota",
                      },
                    ]
                  : []),
              ],
            },
          ]
            .filter((group) => group.items.length)
            .map((group) => (
              <div className="ks-nav-group" key={group.group}>
                <span className="ks-nav-label">{group.group}</span>
                {group.items.map((item) => {
                  const target = item as {
                    label: string;
                    icon: string;
                    page?: string;
                    section?: string;
                  };
                  const active = target.page
                    ? page === target.page
                    : page === "operations" &&
                      operationSection === target.section;
                  return (
                    <button
                      key={target.label}
                      type="button"
                      className={active ? "ks-nav-active" : ""}
                      aria-current={active ? "page" : undefined}
                      onClick={() => {
                        if (target.section)
                          openOperation(target.section as OperationSection);
                        else setPage(target.page as Page);
                        setNewBooking(false);
                        setSelectedId("");
                        setSearch("");
                      }}
                    >
                      <Icon name={target.icon as IconName} size={17} />
                      {target.label}
                      {target.page === "tasks" && !!tasks.data?.open_count && (
                        <span
                          className="ks-nav-count"
                          aria-label={tr(
                            "Open assigned tasks",
                            "Kazi ulizopewa zinazoendelea",
                          )}
                        >
                          {tasks.data.open_count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
        </nav>
        <div className="ks-sidebar-bottom">
          <div className="ks-service-note">
            <span className="ks-service-dot" />
            {tr("Private staff workspace", "Sehemu binafsi ya wafanyakazi")}
          </div>
          <button type="button" onClick={() => void signOutNow()}>
            {tr("Sign out", "Toka")}
          </button>
        </div>
      </aside>
      <div className="ks-main">
        <header className="ks-topbar">
          <button
            type="button"
            className="ks-mobile-brand"
            aria-label={tr(
              "Reload Karibu Stay workspace",
              "Pakia upya sehemu ya kazi ya Karibu Stay",
            )}
            onClick={() => window.location.reload()}
          >
            <BrandLockup compact />
          </button>
          <div className="ks-global-search">
            <Icon name="search" size={17} />
            <input
              aria-label={tr(
                "Search rooms or guests",
                "Tafuta vyumba au wageni",
              )}
              placeholder={tr(
                "Search rooms or guests…",
                "Tafuta vyumba au wageni…",
              )}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search.trim() && (
              <div className="ks-search-results">
                <small>{tr("Quick results", "Matokeo ya haraka")}</small>
                {roomItems
                  .filter((r) =>
                    (r.number + " " + r.room_type)
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .slice(0, 4)
                  .map((r) => (
                    <button
                      key={r.id}
                      onClick={() => {
                        setPage("rooms");
                        setSearch("");
                      }}
                    >
                      <Icon name="rooms" size={16} />
                      <span>
                        {tr("Room", "Chumba")} {r.number}
                        <small>{r.room_type}</small>
                      </span>
                      <Icon name="chevron" size={14} />
                    </button>
                  ))}
                {items
                  .filter((r) =>
                    r.guest_name.toLowerCase().includes(search.toLowerCase()),
                  )
                  .slice(0, 4)
                  .map((r) => (
                    <button
                      key={r.id}
                      onClick={() => {
                        showStay(r.id);
                        setSearch("");
                      }}
                    >
                      <Icon name="people" size={16} />
                      <span>
                        {r.guest_name}
                        <small>
                          {date(r.arrival)} · {r.room_number}
                        </small>
                      </span>
                      <Icon name="chevron" size={14} />
                    </button>
                  ))}
                <button
                  className="ks-search-dismiss"
                  onClick={() => setSearch("")}
                >
                  {tr("Close search", "Funga utafutaji")}
                </button>
              </div>
            )}
          </div>
          <div className="ks-breadcrumb">
            {property.name} <span>/</span>{" "}
            {
              {
                today: tr("Dashboard", "Muhtasari"),
                reservations: tr("Reservations", "Nafasi"),
                rooms: tr("Rooms", "Vyumba"),
                finance: tr("Folio & payments", "Hesabu na malipo"),
                operations: tr("Operations", "Uendeshaji"),
                team: tr("Team & access", "Timu na ufikiaji"),
                tasks: tr("My tasks", "Kazi zangu"),
              }[page]
            }
          </div>
          <div className="ks-top-actions">
            {me.data && me.data.properties.length > 1 && (
              <label className="ks-property-select">
                <span className="ks-sr-only">{tr("Property", "Hoteli")}</span>
                <select
                  value={property.id}
                  onChange={(event) => {
                    setPropertyId(event.target.value);
                    setPage("today");
                    setSelectedId("");
                    setWorkOrderId("");
                    setNewBooking(false);
                    setNewRoom(false);
                    setEditingRoomId("");
                    setOpenDocumentId("");
                  }}
                >
                  {me.data.properties.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="ks-language" aria-label={tr("Language", "Lugha")}>
              {(["en", "sw"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={locale === value}
                  onClick={() => useHotel.getState().setLocale(value)}
                >
                  {value === "en" ? "EN" : "SW"}
                </button>
              ))}
            </div>
            <button
              className="ks-icon-button ks-theme-button"
              type="button"
              aria-label={
                theme === "dark"
                  ? tr("Use light appearance", "Tumia mwonekano mweupe")
                  : tr("Use dark appearance", "Tumia mwonekano mweusi")
              }
              onClick={() =>
                useHotel
                  .getState()
                  .setTheme(theme === "dark" ? "light" : "dark")
              }
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
            </button>
            <span className="ks-role">
              {property.role.replaceAll("_", " ")}
            </span>
            <button
              className="ks-top-signout"
              type="button"
              onClick={() => void signOutNow()}
            >
              {tr("Sign out", "Toka")}
            </button>
          </div>
        </header>
        <main className="ks-content" ref={contentRef}>
          <div className="ks-page-toolbar">
            <CurrencyControl locale={locale} />
          </div>
          {(property.is_reference || property.reference_setup_allowed) && (
            <div className="ks-reference-banner">
              <Icon name="leaf" size={16} />
              <span>
                <strong>
                  {tr(
                    "The Quiet Stay · Reference hotel",
                    "The Quiet Stay · Hoteli ya mfano",
                  )}
                </strong>
                {tr(
                  "Fictional guests, payments and room inventory for exploring every workflow.",
                  "Wageni, malipo na vyumba vya kubuni kwa kujaribu hatua zote.",
                )}
              </span>
              {property.reference_setup_allowed && (
                <button
                  className="ks-button"
                  disabled={mutation.isPending}
                  onClick={() =>
                    run({ path: `${base}/reference/setup`, method: "POST" })
                  }
                >
                  {mutation.isPending
                    ? tr("Preparing hotel…", "Inaandaa hoteli…")
                    : tr("Set up reference hotel", "Andaa hoteli ya mfano")}
                </button>
              )}
            </div>
          )}

          {feedback && (
            <div
              role={feedback.error ? "alert" : "status"}
              className={`ks-feedback ${feedback.error ? "ks-feedback-error" : ""}`}
            >
              {feedback.message}
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label={tr("Dismiss message", "Funga ujumbe")}
              >
                ×
              </button>
            </div>
          )}
          {(page === "tasks" ||
            (page === "today" && property.role === "maintenance")) && (
            <TasksWeb
              data={tasks.data}
              loading={tasks.isPending}
              error={tasks.error}
              locale={locale}
              onOpen={setWorkOrderId}
            />
          )}
          {page === "team" && canManage && (
            <TeamWeb base={base} property={property} locale={locale} />
          )}
          {page === "today" && property.role !== "maintenance" && (
            <DashboardWeb
              base={base}
              property={property}
              rooms={roomItems}
              stays={items}
              locale={locale}
              onPage={setPage}
              onOperation={openOperation}
              onStay={showStay}
              onWorkOrder={setWorkOrderId}
              onNewReservation={() => {
                setPage("reservations");
                setNewBooking(true);
              }}
            />
          )}

          {page === "reservations" && (
            <>
              <div className="ks-page-head">
                <div>
                  <span className="ks-eyebrow">
                    {tr("Front desk", "Mapokezi")}
                  </span>
                  <h1>{tr("Reservations", "Nafasi")}</h1>
                  <p>
                    {tr(
                      "Manage arrivals, stays and departures in one place.",
                      "Simamia kuwasili, ukaaji na kuondoka sehemu moja.",
                    )}
                  </p>
                </div>
                {canDesk && (
                  <button
                    className="ks-button"
                    onClick={() => {
                      setNewBooking(true);
                      setSelectedId("");
                    }}
                  >
                    {tr("New reservation", "Nafasi mpya")}{" "}
                    <span aria-hidden="true">+</span>
                  </button>
                )}
              </div>
              <div
                className={`ks-workspace ${newBooking || selected ? "ks-workspace-detail" : ""}`}
              >
                <section className="ks-panel">
                  {section(
                    tr(
                      "Upcoming & recent stays",
                      "Ukaaji ujao na wa hivi karibuni",
                    ),
                    tr(
                      "From the past week through the next 90 days",
                      "Kuanzia wiki iliyopita hadi siku 90 zijazo",
                    ),
                  )}
                  <div
                    className="ks-list-controls"
                    aria-label={tr(
                      "Reservation filters and sorting",
                      "Vichujio na mpangilio wa nafasi",
                    )}
                  >
                    <label className="ks-list-search">
                      <span>{tr("Search stays", "Tafuta nafasi")}</span>
                      <input
                        type="search"
                        value={reservationQuery}
                        onChange={(event) =>
                          setReservationQuery(event.target.value)
                        }
                        placeholder={tr(
                          "Guest, room, or email",
                          "Mgeni, chumba au barua pepe",
                        )}
                      />
                    </label>
                    <label>
                      <span>{tr("Status", "Hali")}</span>
                      <select
                        value={reservationStatus}
                        onChange={(event) =>
                          setReservationStatus(event.target.value)
                        }
                      >
                        <option value="all">
                          {tr("All stays", "Nafasi zote")}
                        </option>
                        <option value="reserved">{status("reserved")}</option>
                        <option value="inhouse">{status("inhouse")}</option>
                        <option value="departed">{status("departed")}</option>
                        <option value="cancelled">{status("cancelled")}</option>
                      </select>
                    </label>
                    <label>
                      <span>{tr("Sort by", "Panga kwa")}</span>
                      <select
                        value={reservationSort}
                        onChange={(event) =>
                          setReservationSort(event.target.value)
                        }
                      >
                        <option value="arrival">
                          {tr("Arrival date", "Tarehe ya kuwasili")}
                        </option>
                        <option value="guest">
                          {tr("Guest name", "Jina la mgeni")}
                        </option>
                        <option value="room">
                          {tr("Room number", "Namba ya chumba")}
                        </option>
                      </select>
                    </label>
                    <small className="ks-list-count">
                      {filteredReservations.length} {tr("shown", "zinaonekana")}
                    </small>
                  </div>
                  {!canViewGuests ? (
                    <Empty>
                      {tr(
                        "Guest details are restricted for your role.",
                        "Taarifa za wageni zimezuiwa kwa jukumu lako.",
                      )}
                    </Empty>
                  ) : stays.isPending ? (
                    <Loading />
                  ) : stays.error ? (
                    <ErrorText message={String(stays.error)} />
                  ) : filteredReservations.length ? (
                    filteredReservations.map((item) => (
                      <StayRow
                        key={item.id}
                        item={item}
                        date={date}
                        status={status}
                        onClick={() => showStay(item.id)}
                        selected={item.id === selectedId}
                      />
                    ))
                  ) : (
                    <Empty>
                      {tr(
                        items.length
                          ? "No stays match these filters."
                          : "No reservations yet. Add a room, then create the first reservation.",
                        items.length
                          ? "Hakuna nafasi zinazolingana na vichujio hivi."
                          : "Hakuna nafasi bado. Ongeza chumba, kisha weka nafasi ya kwanza.",
                      )}
                    </Empty>
                  )}
                </section>
                {newBooking && canDesk && (
                  <section className="ks-panel ks-detail">
                    <div className="ks-panel-top">
                      <h2>{tr("New reservation", "Nafasi mpya")}</h2>
                      <button
                        type="button"
                        onClick={() => setNewBooking(false)}
                        aria-label={tr("Close", "Funga")}
                      >
                        ×
                      </button>
                    </div>
                    <form
                      className="ks-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const body = {
                          room_id: roomId,
                          ...(ratePlanId ? { rate_plan_id: ratePlanId } : {}),
                          guest_name: guestName.trim(),
                          guest_email: guestEmail.trim() || null,
                          arrival,
                          departure,
                          adults: Number(adults),
                          source: "direct",
                          guest_locale: locale,
                        };
                        const fingerprint = JSON.stringify(body);
                        if (bookingAttempt.current?.body !== fingerprint)
                          bookingAttempt.current = {
                            body: fingerprint,
                            key: newKey(),
                          };
                        run(
                          {
                            path: `${base}/reservations`,
                            method: "POST",
                            requestKey: bookingAttempt.current.key,
                            body,
                          },
                          () => {
                            bookingAttempt.current = null;
                            setNewBooking(false);
                            setGuestName("");
                            setGuestEmail("");
                            setRoomId("");
                            setRatePlanId("");
                          },
                        );
                      }}
                    >
                      <label>
                        {tr("Guest name", "Jina la mgeni")}
                        <input
                          required
                          minLength={2}
                          maxLength={200}
                          value={guestName}
                          onChange={(e) => setGuestName(e.target.value)}
                        />
                      </label>
                      <label>
                        {tr("Email (optional)", "Barua pepe (si lazima)")}
                        <input
                          type="email"
                          value={guestEmail}
                          onChange={(e) => setGuestEmail(e.target.value)}
                        />
                      </label>
                      <label>
                        {tr("Room", "Chumba")}
                        <select
                          required
                          value={roomId}
                          onChange={(e) => {
                            setRoomId(e.target.value);
                            setRatePlanId("");
                          }}
                        >
                          <option value="">
                            {tr("Select a room", "Chagua chumba")}
                          </option>
                          {roomItems
                            .filter(
                              (room) =>
                                !room.blocked_reason && !room.maintenance_open,
                            )
                            .map((room) => (
                              <option key={room.id} value={room.id}>
                                {room.number} · {room.room_type} ·{" "}
                                {money(room.nightly_rate_tzs)}
                              </option>
                            ))}
                        </select>
                      </label>
                      {roomId && (
                        <label>
                          {tr("Rate plan", "Mpango wa bei")}
                          <select
                            value={ratePlanId}
                            onChange={(event) =>
                              setRatePlanId(event.target.value)
                            }
                          >
                            <option value="">
                              {tr("Room base rate", "Bei ya msingi ya chumba")}
                            </option>
                            {bookingRates.data?.plans
                              .filter(
                                (plan) =>
                                  plan.active &&
                                  plan.room_type ===
                                    roomItems.find((room) => room.id === roomId)
                                      ?.room_type,
                              )
                              .map((plan) => (
                                <option key={plan.id} value={plan.id}>
                                  {plan.name} · {money(plan.nightly_rate_tzs)}
                                </option>
                              ))}
                          </select>
                        </label>
                      )}
                      <div className="ks-form-pair">
                        <label>
                          {tr("Arrival", "Kuwasili")}
                          <input
                            type="date"
                            required
                            value={arrival}
                            onChange={(e) => setArrival(e.target.value)}
                          />
                        </label>
                        <label>
                          {tr("Departure", "Kuondoka")}
                          <input
                            type="date"
                            required
                            min={plusDays(arrival, 1)}
                            value={departure}
                            onChange={(e) => setDeparture(e.target.value)}
                          />
                        </label>
                      </div>
                      <label>
                        {tr("Adults", "Watu wazima")}
                        <input
                          type="number"
                          min="1"
                          max="20"
                          required
                          value={adults}
                          onChange={(e) => setAdults(e.target.value)}
                        />
                      </label>
                      <div className="ks-form-note">
                        {bookingQuote.isPending && roomId
                          ? tr("Checking quote… ", "Tunaangalia bei… ")
                          : null}
                        {bookingQuote.data
                          ? tr(
                              `Quote for ${bookingQuote.data.quote.nights} night(s): ${money(bookingQuote.data.quote.total_tzs)}. `,
                              `Makadirio ya usiku ${bookingQuote.data.quote.nights}: ${money(bookingQuote.data.quote.total_tzs)}. `,
                            )
                          : null}
                        {bookingQuote.error && roomId
                          ? `${String(bookingQuote.error)} `
                          : null}
                        {tr(
                          "The room charge is recorded in TZS. Taxes and fiscal receipts are not configured.",
                          "Gharama ya chumba inaandikwa kwa TZS. Kodi na risiti za fedha bado hazijawekwa.",
                        )}
                      </div>
                      <button
                        className="ks-button"
                        type="submit"
                        disabled={
                          mutation.isPending ||
                          !roomId ||
                          departure <= arrival ||
                          !bookingQuote.data
                        }
                      >
                        {mutation.isPending
                          ? tr("Saving…", "Inahifadhi…")
                          : tr("Reserve room", "Weka nafasi")}
                      </button>
                    </form>
                  </section>
                )}
                {selected && !newBooking && (
                  <section className="ks-panel ks-detail">
                    <div className="ks-panel-top">
                      <div>
                        <span className="ks-eyebrow">
                          {tr("Guest stay", "Ukaaji wa mgeni")}
                        </span>
                        <h2>{selected.guest_name}</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedId("")}
                        aria-label={tr("Close details", "Funga taarifa")}
                      >
                        ×
                      </button>
                    </div>
                    <Status
                      value={selected.status}
                      label={status(selected.status)}
                    />
                    <div className="ks-facts">
                      <div>
                        <small>{tr("Room", "Chumba")}</small>
                        <strong>{selected.room_number}</strong>
                      </div>
                      <div>
                        <small>{tr("Arrival", "Kuwasili")}</small>
                        <strong>{date(selected.arrival)}</strong>
                      </div>
                      <div>
                        <small>{tr("Departure", "Kuondoka")}</small>
                        <strong>{date(selected.departure)}</strong>
                      </div>
                      <div>
                        <small>{tr("Balance", "Salio")}</small>
                        <strong>{money(selected.balance_tzs)}</strong>
                      </div>
                    </div>
                    {canDesk && selected.status === "reserved" && (
                      <button
                        className="ks-button"
                        disabled={mutation.isPending}
                        onClick={() =>
                          run({
                            path: `${base}/reservations/${selected.id}/check-in`,
                            method: "POST",
                          })
                        }
                      >
                        {tr("Check in", "Mpokee mgeni")}
                      </button>
                    )}
                    {canDesk && selected.status === "reserved" && (
                      <button
                        className="ks-quiet-action"
                        disabled={mutation.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              tr(
                                "Cancel this reservation? Any payment will remain as a refund liability until a refund is recorded.",
                                "Ghairi nafasi hii? Malipo yatabaki kama deni la kurejesha hadi marejesho yaandikwe.",
                              ),
                            )
                          )
                            run({
                              path: `${base}/reservations/${selected.id}/cancel`,
                              method: "POST",
                            });
                        }}
                      >
                        {tr("Cancel reservation", "Ghairi nafasi")}
                      </button>
                    )}
                    {canDesk && selected.status === "inhouse" && (
                      <button
                        className="ks-button"
                        disabled={
                          mutation.isPending ||
                          Number(selected.balance_tzs) !== 0
                        }
                        onClick={() =>
                          run({
                            path: `${base}/reservations/${selected.id}/check-out`,
                            method: "POST",
                          })
                        }
                      >
                        {tr("Check out", "Muondoe mgeni")}
                      </button>
                    )}
                    {selected.status === "inhouse" &&
                      Number(selected.balance_tzs) !== 0 && (
                        <p className="ks-hint">
                          {tr(
                            "Clear the balance before check-out.",
                            "Lipa salio kabla ya kuondoka.",
                          )}
                        </p>
                      )}
                    <div className="ks-divider" />
                    <h3>{tr("Folio", "Hesabu ya mgeni")}</h3>
                    {folio.isPending ? (
                      <Loading />
                    ) : folio.error ? (
                      <ErrorText message={String(folio.error)} />
                    ) : (
                      folio.data?.entries.map((entry) => (
                        <div className="ks-folio-row" key={entry.id}>
                          <span>
                            {entry.description}
                            <small>{entry.kind.replaceAll("_", " ")}</small>
                            {entry.settlement_currency &&
                              entry.settlement_currency !== "TZS" && (
                                <small>
                                  {tr("Original", "Awali")}{" "}
                                  {entry.settlement_currency}{" "}
                                  {formatCurrencyAmount(
                                    entry.original_amount ?? "0",
                                    entry.settlement_currency,
                                    locale,
                                  )}
                                  {" · "}{" "}
                                  {tr(
                                    "Booked rate",
                                    "Kiwango kilichohifadhiwa",
                                  )}{" "}
                                  {ledgerMoney(entry.tzs_per_unit ?? "1")} /{" "}
                                  {entry.settlement_currency} 1
                                </small>
                              )}
                          </span>
                          <strong>{money(entry.amount_tzs)}</strong>
                        </div>
                      ))
                    )}
                    {canFinance &&
                      ["reserved", "inhouse"].includes(selected.status) &&
                      Number(selected.balance_tzs) > 0 && (
                        <form
                          className="ks-form ks-payment"
                          onSubmit={(event) => {
                            event.preventDefault();
                            const body = {
                              currency: paymentCurrency,
                              amount: paymentAmount,
                              ...(paymentCurrency === "TZS"
                                ? { amount_tzs: Number(paymentAmount) }
                                : {}),
                              ...(paymentCurrency !== "TZS"
                                ? { tzs_per_unit: paymentRate }
                                : {}),
                              method: paymentMethod,
                              reference:
                                paymentMethod === "cash"
                                  ? null
                                  : paymentReference.trim(),
                            };
                            const fingerprint = `${selected.id}:${JSON.stringify(body)}`;
                            if (paymentAttempt.current?.body !== fingerprint)
                              paymentAttempt.current = {
                                body: fingerprint,
                                key: newKey(),
                              };
                            run(
                              {
                                path: `${base}/reservations/${selected.id}/payments`,
                                method: "POST",
                                requestKey: paymentAttempt.current.key,
                                body,
                              },
                              () => {
                                paymentAttempt.current = null;
                                setPaymentAmount("");
                                setPaymentReference("");
                              },
                            );
                          }}
                        >
                          <h3>
                            {tr(
                              "Record an external payment",
                              "Andika malipo ya nje",
                            )}
                          </h3>
                          <p className="ks-hint">
                            {tr(
                              "This records money already received; it does not charge a card or wallet.",
                              "Hii inaandika malipo yaliyopokelewa; haitozi kadi au pochi.",
                            )}
                          </p>
                          <RecordCurrencyFields
                            purpose="payment"
                            foreignEnabled={multiCurrencyReady}
                            currency={paymentCurrency}
                            rate={paymentRate}
                            onCurrency={(currency) => {
                              setPaymentCurrency(currency);
                              setPaymentRate(defaultRate(currency));
                              setPaymentAmount("");
                            }}
                            onRate={setPaymentRate}
                            locale={locale}
                          />
                          <label>
                            {tr(
                              `Amount received (${paymentCurrency})`,
                              `Kiasi kilichopokelewa (${paymentCurrency})`,
                            )}
                            <input
                              type="number"
                              min={paymentCurrency === "TZS" ? "1" : "0.01"}
                              max={
                                paymentCurrency === "TZS"
                                  ? Number(selected.balance_tzs)
                                  : undefined
                              }
                              step={paymentCurrency === "TZS" ? "1" : "0.01"}
                              required
                              value={paymentAmount}
                              onChange={(e) => setPaymentAmount(e.target.value)}
                            />
                          </label>
                          <p
                            className="ks-currency-entry-preview"
                            aria-live="polite"
                          >
                            {paymentTzs !== null
                              ? tr(
                                  `Posts ${ledgerMoney(paymentTzs)} against a ${ledgerMoney(selected.balance_tzs)} balance.`,
                                  `Inaandika ${ledgerMoney(paymentTzs)} kwenye salio la ${ledgerMoney(selected.balance_tzs)}.`,
                                )
                              : tr(
                                  "Enter an amount and, for USD/GBP, an agreed exchange rate.",
                                  "Weka kiasi na, kwa USD/GBP, kiwango kilichokubaliwa.",
                                )}
                          </p>
                          <label>
                            {tr("Method", "Njia")}
                            <select
                              value={paymentMethod}
                              onChange={(e) => setPaymentMethod(e.target.value)}
                            >
                              <option value="cash">
                                {tr("Cash", "Taslimu")}
                              </option>
                              <option value="bank_transfer">
                                {tr("Bank transfer", "Uhamisho wa benki")}
                              </option>
                              <option value="mobile_money">
                                {tr("Mobile money", "Pesa kwa simu")}
                              </option>
                              <option value="card_external">
                                {tr("External card", "Kadi ya nje")}
                              </option>
                            </select>
                          </label>
                          {paymentMethod !== "cash" && (
                            <label>
                              {tr("Provider reference", "Rejea ya mtoa huduma")}
                              <input
                                required
                                maxLength={100}
                                value={paymentReference}
                                onChange={(event) =>
                                  setPaymentReference(event.target.value)
                                }
                              />
                            </label>
                          )}
                          <button
                            className="ks-button"
                            type="submit"
                            disabled={
                              mutation.isPending ||
                              paymentTzs === null ||
                              (paymentCurrency !== "TZS" &&
                                !multiCurrencyReady) ||
                              paymentTzs > Number(selected.balance_tzs)
                            }
                          >
                            {tr("Record payment", "Andika malipo")}
                          </button>
                        </form>
                      )}
                    {canFinance &&
                      (folio.data?.entries.some(
                        (entry) => entry.kind === "payment",
                      ) ??
                        false) && (
                        <form
                          className="ks-form ks-payment"
                          onSubmit={(event) => {
                            event.preventDefault();
                            const body = {
                              payment_entry_id: refundPaymentId,
                              currency: refundCurrency,
                              amount: refundAmount,
                              ...(refundCurrency === "TZS"
                                ? { amount_tzs: Number(refundAmount) }
                                : {}),
                              reason: refundReason.trim(),
                              reference: refundReference.trim(),
                            };
                            const fingerprint = `${selected.id}:${JSON.stringify(body)}`;
                            if (refundAttempt.current?.body !== fingerprint)
                              refundAttempt.current = {
                                body: fingerprint,
                                key: newKey(),
                              };
                            run(
                              {
                                path: `${base}/reservations/${selected.id}/refunds`,
                                method: "POST",
                                requestKey: refundAttempt.current.key,
                                body,
                              },
                              () => {
                                refundAttempt.current = null;
                                setRefundAmount("");
                                setRefundReason("");
                                setRefundReference("");
                              },
                            );
                          }}
                        >
                          <h3>
                            {tr(
                              "Record an external refund",
                              "Andika marejesho ya nje",
                            )}
                          </h3>
                          <p className="ks-hint">
                            {tr(
                              "Only record a refund after money has actually been returned. This does not send funds.",
                              "Andika marejesho baada ya fedha kurudishwa kweli. Hii haitumi fedha.",
                            )}
                          </p>
                          <label>
                            {tr("Original payment", "Malipo ya awali")}
                            <select
                              required
                              value={refundPaymentId}
                              onChange={(event) => {
                                setRefundPaymentId(event.target.value);
                                setRefundAmount("");
                              }}
                            >
                              <option value="">
                                {tr("Choose payment", "Chagua malipo")}
                              </option>
                              {folio.data?.entries
                                .filter((entry) => entry.kind === "payment")
                                .map((entry) => (
                                  <option value={entry.id} key={entry.id}>
                                    {entry.settlement_currency ?? "TZS"}{" "}
                                    {formatCurrencyAmount(
                                      -Number(
                                        entry.original_amount ??
                                          entry.amount_tzs,
                                      ),
                                      entry.settlement_currency ?? "TZS",
                                      locale,
                                    )}{" "}
                                    · {entry.payment_method} ·{" "}
                                    {entry.external_reference ||
                                      date(entry.created_at)}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label>
                            {tr(
                              `Amount refunded (${refundCurrency})`,
                              `Kiasi kilichorejeshwa (${refundCurrency})`,
                            )}
                            <input
                              type="number"
                              min={refundCurrency === "TZS" ? "1" : "0.01"}
                              step={refundCurrency === "TZS" ? "1" : "0.01"}
                              max={refundAvailable}
                              required
                              value={refundAmount}
                              onChange={(event) =>
                                setRefundAmount(event.target.value)
                              }
                            />
                          </label>
                          {refundPayment && (
                            <p className="ks-currency-entry-preview">
                              {tr("Refundable", "Inaweza kurejeshwa")}{" "}
                              {refundCurrency}{" "}
                              {formatCurrencyAmount(
                                refundAvailable,
                                refundCurrency,
                                locale,
                              )}
                              .{" "}
                              {tr(
                                "Uses the original payment rate",
                                "Hutumia kiwango cha malipo ya awali",
                              )}{" "}
                              {ledgerMoney(refundPayment.tzs_per_unit ?? "1")} /{" "}
                              {refundCurrency} 1.
                            </p>
                          )}
                          <label>
                            {tr("Reason", "Sababu")}
                            <input
                              required
                              minLength={3}
                              maxLength={300}
                              value={refundReason}
                              onChange={(event) =>
                                setRefundReason(event.target.value)
                              }
                            />
                          </label>
                          <label>
                            {tr("Refund reference", "Rejea ya marejesho")}
                            <input
                              required
                              maxLength={100}
                              value={refundReference}
                              onChange={(event) =>
                                setRefundReference(event.target.value)
                              }
                            />
                          </label>
                          <button
                            className="ks-button"
                            disabled={
                              mutation.isPending ||
                              !refundPaymentId ||
                              refundTzs === null ||
                              (refundCurrency !== "TZS" &&
                                !multiCurrencyReady) ||
                              Number(refundAmount) > refundAvailable
                            }
                          >
                            {tr("Record refund", "Andika marejesho")}
                          </button>
                        </form>
                      )}
                    {canFinance && (
                      <div className="ks-document-tools">
                        <h3>
                          {tr("Commercial documents", "Nyaraka za biashara")}
                        </h3>
                        <p className="ks-hint">
                          {tr(
                            "Invoices, statements and pro formas keep their chosen currency and exchange rate. These commercial records are not tax invoices or fiscal receipts.",
                            "Ankara, taarifa na makadirio huhifadhi sarafu na kiwango kilichochaguliwa. Rekodi hizi za biashara si ankara za kodi au risiti za fiskali.",
                          )}
                        </p>
                        <div className="ks-form">
                          <RecordCurrencyFields
                            purpose="document"
                            foreignEnabled={multiCurrencyReady}
                            currency={documentCurrency}
                            rate={documentRate}
                            onCurrency={(currency) => {
                              setDocumentCurrency(currency);
                              setDocumentRate(defaultRate(currency));
                            }}
                            onRate={setDocumentRate}
                            locale={locale}
                          />
                        </div>
                        <div className="ks-ops-actions">
                          {(["invoice", "statement", "pro_forma"] as const).map(
                            (kind) => (
                              <button
                                key={kind}
                                type="button"
                                disabled={
                                  mutation.isPending ||
                                  !documentRateValid ||
                                  (kind === "invoice" && !multiCurrencyReady) ||
                                  (documentCurrency !== "TZS" &&
                                    !multiCurrencyReady)
                                }
                                onClick={() => {
                                  const body = {
                                    kind,
                                    locale,
                                    currency: documentCurrency,
                                    ...(documentCurrency !== "TZS"
                                      ? { tzs_per_unit: documentRate }
                                      : {}),
                                  };
                                  const fingerprint = `${selected.id}:${JSON.stringify(body)}`;
                                  if (
                                    documentAttempt.current?.body !==
                                    fingerprint
                                  )
                                    documentAttempt.current = {
                                      body: fingerprint,
                                      key: newKey(),
                                    };
                                  run(
                                    {
                                      path: `${base}/reservations/${selected.id}/documents`,
                                      method: "POST",
                                      requestKey: documentAttempt.current.key,
                                      body,
                                    },
                                    () => {
                                      documentAttempt.current = null;
                                    },
                                  );
                                }}
                              >
                                {kind === "invoice"
                                  ? tr("Create invoice", "Tengeneza ankara")
                                  : kind === "statement"
                                    ? tr(
                                        "Create statement",
                                        "Tengeneza taarifa",
                                      )
                                    : tr(
                                        "Create pro forma",
                                        "Tengeneza makadirio",
                                      )}
                              </button>
                            ),
                          )}
                        </div>
                        {documents.data?.documents.map((document) => (
                          <button
                            key={document.id}
                            className="ks-document-link"
                            onClick={() =>
                              setOpenDocumentId(
                                openDocumentId === document.id
                                  ? ""
                                  : document.id,
                              )
                            }
                          >
                            {document.kind.replaceAll("_", " ")} #
                            {document.document_number} ·{" "}
                            {document.snapshot.currency ?? "TZS"} →
                          </button>
                        ))}
                        {documents.data?.documents
                          .filter((document) => document.id === openDocumentId)
                          .map((document) => (
                            <div className="ks-document" key={document.id}>
                              <span className="ks-eyebrow">
                                {tr("Commercial record", "Rekodi ya biashara")}
                              </span>
                              <h3>{document.snapshot.property_name}</h3>
                              <p>
                                {document.kind.replaceAll("_", " ")} #
                                {document.document_number}
                              </p>
                              <p>
                                {document.snapshot.reservation.guest_name} ·{" "}
                                {date(document.snapshot.reservation.arrival)} –{" "}
                                {date(document.snapshot.reservation.departure)}
                              </p>
                              <p className="ks-document-currency">
                                {tr("Document currency", "Sarafu ya hati")}:{" "}
                                <strong>
                                  {document.snapshot.currency ?? "TZS"}
                                </strong>
                                {document.snapshot.currency &&
                                  document.snapshot.currency !== "TZS" && (
                                    <>
                                      {" "}
                                      · {document.snapshot.currency} 1 ={" "}
                                      {ledgerMoney(
                                        document.snapshot.tzs_per_unit ?? "1",
                                      )}
                                    </>
                                  )}
                              </p>
                              {document.snapshot.entries.map((entry) => (
                                <div className="ks-folio-row" key={entry.id}>
                                  <span>{entry.description}</span>
                                  <strong>
                                    {formatCurrencyAmount(
                                      entry.amount_document ?? entry.amount_tzs,
                                      document.snapshot.currency ?? "TZS",
                                      document.locale as "en" | "sw",
                                    )}
                                  </strong>
                                </div>
                              ))}
                              <div className="ks-folio-row">
                                <strong>{tr("Balance", "Salio")}</strong>
                                <strong>
                                  {formatCurrencyAmount(
                                    document.snapshot.balance_document ??
                                      document.snapshot.balance_tzs,
                                    document.snapshot.currency ?? "TZS",
                                    document.locale as "en" | "sw",
                                  )}
                                </strong>
                              </div>
                              {document.snapshot.currency &&
                                document.snapshot.currency !== "TZS" && (
                                  <p className="ks-hint">
                                    {tr(
                                      "Base ledger balance",
                                      "Salio la uhasibu wa msingi",
                                    )}
                                    :{" "}
                                    {ledgerMoney(document.snapshot.balance_tzs)}
                                  </p>
                                )}
                              <p className="ks-hint">
                                {document.snapshot.notice}
                              </p>
                              <button
                                type="button"
                                onClick={() => window.print()}
                              >
                                {tr("Print record", "Chapisha rekodi")}
                              </button>
                            </div>
                          ))}
                      </div>
                    )}
                  </section>
                )}
              </div>
            </>
          )}

          {page === "rooms" && (
            <>
              <div className="ks-page-head">
                <div>
                  <span className="ks-eyebrow">
                    {tr("Housekeeping", "Usafi wa vyumba")}
                  </span>
                  <h1>{tr("Room readiness", "Hali ya vyumba")}</h1>
                  <p>
                    {tr(
                      "A clear handoff between the front desk and housekeeping.",
                      "Makabidhiano ya wazi kati ya mapokezi na usafi.",
                    )}
                  </p>
                </div>
                {canManage && (
                  <button
                    className="ks-button"
                    onClick={() => setNewRoom((value) => !value)}
                  >
                    {tr("Add room", "Ongeza chumba")}{" "}
                    <span aria-hidden="true">+</span>
                  </button>
                )}
              </div>
              {newRoom && canManage && (
                <section className="ks-panel ks-inline-form">
                  <h2>{tr("Add a room", "Ongeza chumba")}</h2>
                  <form
                    className="ks-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      run(
                        {
                          path: `${base}/rooms`,
                          method: "POST",
                          body: {
                            number: roomNumber.trim(),
                            room_type: roomType.trim(),
                            nightly_rate_tzs: Number(roomRate),
                            blocked_reason: roomBlocked
                              ? "Pending real inventory verification"
                              : null,
                          },
                        },
                        () => {
                          setNewRoom(false);
                          setRoomNumber("");
                          setRoomType("");
                          setRoomRate("");
                          setRoomBlocked(true);
                        },
                      );
                    }}
                  >
                    <label>
                      {tr("Room number", "Namba ya chumba")}
                      <input
                        required
                        maxLength={32}
                        value={roomNumber}
                        onChange={(e) => setRoomNumber(e.target.value)}
                      />
                    </label>
                    <label>
                      {tr("Room type", "Aina ya chumba")}
                      <input
                        required
                        maxLength={100}
                        value={roomType}
                        onChange={(e) => setRoomType(e.target.value)}
                      />
                    </label>
                    <label>
                      {tr("Nightly rate (TZS)", "Bei kwa usiku (TZS)")}
                      <input
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={roomRate}
                        onChange={(e) => setRoomRate(e.target.value)}
                      />
                    </label>
                    <label className="ks-checkbox-row">
                      <input
                        type="checkbox"
                        checked={roomBlocked}
                        onChange={(event) =>
                          setRoomBlocked(event.target.checked)
                        }
                      />
                      {tr(
                        "Keep unavailable until real inventory is verified",
                        "Zuia nafasi hadi taarifa halisi za chumba zithibitishwe",
                      )}
                    </label>
                    <button
                      className="ks-button"
                      type="submit"
                      disabled={
                        mutation.isPending ||
                        !Number.isSafeInteger(Number(roomRate)) ||
                        Number(roomRate) <= 0
                      }
                    >
                      {tr("Save room", "Hifadhi chumba")}
                    </button>
                  </form>
                </section>
              )}
              {rooms.isPending ? (
                <Loading />
              ) : rooms.error ? (
                <ErrorText message={String(rooms.error)} />
              ) : roomItems.length ? (
                <>
                  <div
                    className="ks-list-controls"
                    aria-label={tr(
                      "Room filters and sorting",
                      "Vichujio na mpangilio wa vyumba",
                    )}
                  >
                    <label className="ks-list-search">
                      <span>{tr("Search rooms", "Tafuta vyumba")}</span>
                      <input
                        type="search"
                        value={roomQuery}
                        onChange={(event) => setRoomQuery(event.target.value)}
                        placeholder={tr(
                          "Room number or type",
                          "Namba au aina ya chumba",
                        )}
                      />
                    </label>
                    <label>
                      <span>{tr("Room status", "Hali ya chumba")}</span>
                      <select
                        value={roomStatus}
                        onChange={(event) => setRoomStatus(event.target.value)}
                      >
                        <option value="all">
                          {tr("All rooms", "Vyumba vyote")}
                        </option>
                        <option value="ready">{status("ready")}</option>
                        <option value="dirty">{status("dirty")}</option>
                        <option value="inspect">{status("inspect")}</option>
                        <option value="blocked">
                          {tr("Blocked", "Vimezuiwa")}
                        </option>
                      </select>
                    </label>
                    <label>
                      <span>{tr("Sort by", "Panga kwa")}</span>
                      <select
                        value={roomSort}
                        onChange={(event) => setRoomSort(event.target.value)}
                      >
                        <option value="number">
                          {tr("Room number", "Namba ya chumba")}
                        </option>
                        <option value="type">
                          {tr("Room type", "Aina ya chumba")}
                        </option>
                        <option value="rate">
                          {tr("Nightly rate", "Bei ya usiku")}
                        </option>
                      </select>
                    </label>
                    <small className="ks-list-count">
                      {filteredRooms.length} {tr("of", "kati ya")}{" "}
                      {roomItems.length} {tr("rooms", "vyumba")}
                    </small>
                  </div>
                  {filteredRooms.length ? (
                    <div className="ks-room-grid">
                      {filteredRooms.map((room) => (
                        <section
                          className="ks-panel ks-room-card"
                          key={room.id}
                        >
                          <div className="ks-room-card-head">
                            <span className="ks-room-number">
                              {room.number}
                            </span>
                            <Status
                              value={
                                room.blocked_reason || room.maintenance_open
                                  ? "blocked"
                                  : room.housekeeping_status
                              }
                              label={
                                room.blocked_reason || room.maintenance_open
                                  ? tr("Blocked", "Kimezuiwa")
                                  : status(room.housekeeping_status)
                              }
                            />
                          </div>
                          <h2>{room.room_type}</h2>
                          <p>
                            {money(room.nightly_rate_tzs)}{" "}
                            <span>{tr("per night", "kwa usiku")}</span>
                          </p>
                          {(room.blocked_reason || room.maintenance_open) && (
                            <div className="ks-blocked">
                              {room.blocked_reason ||
                                tr(
                                  "Open maintenance ticket",
                                  "Tiketi ya matengenezo iko wazi",
                                )}
                            </div>
                          )}
                          {canManage && (
                            <button
                              className="ks-quiet-action"
                              type="button"
                              onClick={() => {
                                if (editingRoomId === room.id) {
                                  setEditingRoomId("");
                                } else {
                                  setEditingRoomId(room.id);
                                  setEditRoomNumber(room.number);
                                  setEditRoomType(room.room_type);
                                  setEditRoomRate(
                                    String(room.nightly_rate_tzs),
                                  );
                                }
                              }}
                            >
                              {editingRoomId === room.id
                                ? tr("Cancel editing", "Ghairi kuhariri")
                                : tr("Edit details", "Hariri taarifa")}
                            </button>
                          )}
                          {canManage && editingRoomId === room.id && (
                            <form
                              className="ks-form ks-room-edit"
                              onSubmit={(event) => {
                                event.preventDefault();
                                run(
                                  {
                                    path: `${base}/rooms/${room.id}`,
                                    method: "PATCH",
                                    body: {
                                      number: editRoomNumber.trim(),
                                      room_type: editRoomType.trim(),
                                      nightly_rate_tzs: Number(editRoomRate),
                                    },
                                  },
                                  () => setEditingRoomId(""),
                                );
                              }}
                            >
                              <label>
                                {tr("Room number", "Namba ya chumba")}
                                <input
                                  required
                                  maxLength={32}
                                  value={editRoomNumber}
                                  onChange={(event) =>
                                    setEditRoomNumber(event.target.value)
                                  }
                                />
                              </label>
                              <label>
                                {tr("Room type", "Aina ya chumba")}
                                <input
                                  required
                                  maxLength={100}
                                  value={editRoomType}
                                  onChange={(event) =>
                                    setEditRoomType(event.target.value)
                                  }
                                />
                              </label>
                              <label>
                                {tr(
                                  "Nightly rate (TZS)",
                                  "Bei kwa usiku (TZS)",
                                )}
                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  required
                                  value={editRoomRate}
                                  onChange={(event) =>
                                    setEditRoomRate(event.target.value)
                                  }
                                />
                              </label>
                              <button
                                className="ks-button"
                                type="submit"
                                disabled={
                                  mutation.isPending ||
                                  !Number.isSafeInteger(Number(editRoomRate)) ||
                                  Number(editRoomRate) <= 0
                                }
                              >
                                {tr("Save details", "Hifadhi taarifa")}
                              </button>
                            </form>
                          )}
                          {canManage && room.blocked_reason && (
                            <button
                              className="ks-quiet-action"
                              type="button"
                              disabled={mutation.isPending}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    tr(
                                      "Confirm this room exists and is ready to accept reservations?",
                                      "Thibitisha chumba hiki kipo na kinaweza kupokea nafasi?",
                                    ),
                                  )
                                )
                                  run({
                                    path: `${base}/rooms/${room.id}`,
                                    method: "PATCH",
                                    body: { blocked_reason: null },
                                  });
                              }}
                            >
                              {tr("Make available", "Ruhusu nafasi")}
                            </button>
                          )}
                          {canHousekeep && (
                            <div className="ks-status-actions">
                              {(["ready", "dirty", "inspect"] as const).map(
                                (value) => (
                                  <button
                                    key={value}
                                    type="button"
                                    aria-pressed={
                                      room.housekeeping_status === value
                                    }
                                    disabled={
                                      mutation.isPending ||
                                      room.housekeeping_status === value
                                    }
                                    onClick={() =>
                                      run({
                                        path: `${base}/rooms/${room.id}`,
                                        method: "PATCH",
                                        body: { housekeeping_status: value },
                                      })
                                    }
                                  >
                                    {status(value)}
                                  </button>
                                ),
                              )}
                            </div>
                          )}
                        </section>
                      ))}
                    </div>
                  ) : (
                    <section className="ks-panel">
                      <Empty>
                        {tr(
                          "No rooms match these filters.",
                          "Hakuna vyumba vinavyolingana na vichujio hivi.",
                        )}
                      </Empty>
                    </section>
                  )}
                </>
              ) : (
                <section className="ks-panel">
                  <Empty>
                    {tr(
                      "No rooms yet. Add the first room to begin.",
                      "Hakuna vyumba bado. Ongeza chumba cha kwanza ili kuanza.",
                    )}
                  </Empty>
                </section>
              )}
            </>
          )}

          {page === "finance" && canFinance && (
            <>
              <div className="ks-page-head">
                <div>
                  <span className="ks-eyebrow">
                    {tr("Money records", "Rekodi za fedha")}
                  </span>
                  <h1>{tr("Folio & payments", "Hesabu na malipo")}</h1>
                  <p>
                    {tr(
                      "Review open balances and record payments received outside Karibu Stay.",
                      "Kagua salio na andika malipo yaliyopokelewa nje ya Karibu Stay.",
                    )}
                  </p>
                </div>
              </div>
              <section className="ks-panel">
                {section(
                  tr("Open balances", "Salio zilizopo"),
                  tr(
                    "Select a stay to review its folio",
                    "Chagua ukaaji ili kuona hesabu yake",
                  ),
                )}
                {stays.isPending ? (
                  <Loading />
                ) : stays.error ? (
                  <ErrorText message={String(stays.error)} />
                ) : items.filter(
                    (item) =>
                      Number(item.balance_tzs) > 0 &&
                      ["reserved", "inhouse"].includes(item.status),
                  ).length ? (
                  items
                    .filter(
                      (item) =>
                        Number(item.balance_tzs) > 0 &&
                        ["reserved", "inhouse"].includes(item.status),
                    )
                    .map((item) => (
                      <button
                        className="ks-list-row"
                        type="button"
                        key={item.id}
                        onClick={() => showStay(item.id)}
                      >
                        <span className="ks-list-main">
                          <strong>{item.guest_name}</strong>
                          <small>
                            {tr("Room", "Chumba")} {item.room_number} ·{" "}
                            {date(item.arrival)}–{date(item.departure)}
                          </small>
                        </span>
                        <strong>{money(item.balance_tzs)}</strong>
                        <span aria-hidden="true">→</span>
                      </button>
                    ))
                ) : (
                  <Empty>
                    {tr(
                      "No open balances in this period.",
                      "Hakuna salio katika kipindi hiki.",
                    )}
                  </Empty>
                )}
              </section>
            </>
          )}
          {page === "operations" &&
            operationSection === "channels" &&
            canManage && (
              <ChannelsWeb
                key={property.id}
                base={base}
                property={property}
                locale={locale}
                onImports={() => openOperation("ota")}
                onTools={() => openOperation("rates")}
              />
            )}
          {page === "operations" && operationSection !== "channels" && (
            <OperationsWeb
              key={property.id + operationSection}
              initialSection={operationSection}
              onSectionChange={setOperationSection}
              onWorkOrder={setWorkOrderId}
              base={base}
              property={property}
              rooms={roomItems}
              locale={locale}
            />
          )}
        </main>
        <footer className="ks-footer">
          {tr(
            "Karibu Stay · Staff workspace",
            "Karibu Stay · Sehemu ya kazi ya wafanyakazi",
          )}{" "}
          <span>
            {tr(
              "Hotel time: East Africa Time (UTC+3)",
              "Saa za hoteli: Afrika Mashariki (UTC+3)",
            )}
          </span>
        </footer>
      </div>
      {workOrderId && (
        <WorkOrderWeb
          base={base}
          ticketId={workOrderId}
          property={property}
          locale={locale}
          onClose={() => back(locale)}
        />
      )}
      <nav
        className="ks-mobile-nav"
        aria-label={tr("Main navigation", "Urambazaji mkuu")}
      >
        {(
          [
            "today",
            "reservations",
            "rooms",
            "tasks",
            "team",
            "operations",
          ] as const
        )
          .filter(
            (value) => property.role !== "maintenance" || value === "tasks",
          )
          .filter((value) => value !== "reservations" || canViewGuests)
          .filter((value) => value !== "team" || canManage)
          .map((value) => (
            <button
              key={value}
              type="button"
              aria-current={page === value ? "page" : undefined}
              onClick={() => {
                setPage(value);
                setSelectedId("");
                setNewBooking(false);
              }}
            >
              {
                {
                  today: tr("Dashboard", "Muhtasari"),
                  reservations: tr("Stays", "Nafasi"),
                  rooms: tr("Rooms", "Vyumba"),
                  finance: tr("Folio", "Hesabu"),
                  operations: tr("More", "Zaidi"),
                  tasks: tr("My tasks", "Kazi zangu"),
                  team: tr("Team", "Timu"),
                }[value]
              }
              {value === "tasks" && !!tasks.data?.open_count && (
                <span
                  className="ks-mobile-task-count"
                  aria-label={tr(
                    "Open assigned tasks",
                    "Kazi ulizopewa zinazoendelea",
                  )}
                >
                  {tasks.data.open_count}
                </span>
              )}
            </button>
          ))}
      </nav>
    </div>
  );
}

function Status({ value, label }: { value: string; label: string }) {
  return <span className={`ks-status ks-status-${value}`}>{label}</span>;
}
function StayRow({
  item,
  date,
  status,
  onClick,
  selected,
}: {
  item: Reservation;
  date: (value: string) => string;
  status: (value: string) => string;
  onClick: () => void;
  selected?: boolean;
}) {
  return (
    <button
      type="button"
      className={`ks-list-row ${selected ? "ks-list-row-selected" : ""}`}
      onClick={onClick}
    >
      <span className="ks-room-number">{item.room_number}</span>
      <span className="ks-list-main">
        <strong>{item.guest_name}</strong>
        <small>
          {date(item.arrival)} – {date(item.departure)}
        </small>
      </span>
      <Status value={item.status} label={status(item.status)} />
      <span className="ks-row-arrow" aria-hidden="true">
        →
      </span>
    </button>
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="ks-empty">{children}</p>;
}
function Loading() {
  return (
    <div className="ks-loading" role="status">
      <span />
      <span />
      <span />
    </div>
  );
}
function ErrorText({ message }: { message: string }) {
  return (
    <p className="ks-error-text" role="alert">
      {message}
    </p>
  );
}
