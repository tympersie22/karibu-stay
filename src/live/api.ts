import { useHotel } from "@/lib/store";

export type Property = {
  id: string;
  name: string;
  jurisdiction: "mainland" | "zanzibar";
  default_locale: "en" | "sw";
  role:
    | "owner"
    | "manager"
    | "front_desk"
    | "housekeeping"
    | "finance"
    | "maintenance";
  is_reference?: boolean;
  reference_seeded_at?: string | null;
  reference_setup_allowed?: boolean;
};
export type Room = {
  id: string;
  number: string;
  room_type: string;
  nightly_rate_tzs: string;
  housekeeping_status: "ready" | "dirty" | "inspect";
  blocked_reason: string | null;
  maintenance_open?: boolean;
};
export type Reservation = {
  id: string;
  room_id: string;
  room_number: string;
  guest_name: string;
  guest_email: string | null;
  arrival: string;
  departure: string;
  adults: number;
  source: string;
  status: "reserved" | "inhouse" | "departed" | "cancelled";
  nightly_rate_tzs: string;
  balance_tzs: string;
};
export type FolioEntry = {
  id: string;
  kind: "room_charge" | "extra_charge" | "payment" | "refund" | "adjustment";
  amount_tzs: string;
  description: string;
  payment_method: string | null;
  external_reference: string | null;
  created_at: string;
  settlement_currency?: "TZS" | "USD" | "GBP";
  original_amount?: string;
  tzs_per_unit?: string;
  remaining_refundable_amount?: string | null;
};

export function propertyPath(propertyId: string) {
  return `/v1/properties/${encodeURIComponent(propertyId)}`;
}

export async function api<T>(
  getToken: () => Promise<string | null>,
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH";
    body?: unknown;
    requestKey?: string;
  } = {},
): Promise<T> {
  const sw = useHotel.getState().locale === "sw";
  const token = await getToken();
  if (!token)
    throw new Error(
      sw
        ? "Muda wa kuingia umeisha. Ingia tena."
        : "Your session expired. Sign in again.",
    );
  const base = process.env.EXPO_PUBLIC_API_URL;
  if (!base)
    throw new Error(
      sw ? "Huduma haijawekwa tayari." : "The live API is not configured.",
    );
  const response = await fetch(`${base.replace(/\/$/, "")}${path}`, {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.requestKey ? { "Idempotency-Key": options.requestKey } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      translateError(result.error || `HTTP ${response.status}`, sw),
    );
  return result as T;
}
function translateError(code: string, sw: boolean) {
  const messages: Record<string, [string, string]> = {
    work_incomplete: [
      "Complete the checklist and resolve pending costs first.",
      "Kamilisha orodha na uamue gharama zinazosubiri kwanza.",
    ],
    no_pending_approval: [
      "This cost request has already been handled.",
      "Ombi hili la gharama tayari limeshughulikiwa.",
    ],
    reference_setup_disabled: [
      "Reference setup is not enabled for this property.",
      "Mpangilio wa hoteli ya mfano haujawashwa hapa.",
    ],
    room_unavailable: [
      "That room was booked by someone else. Refresh availability.",
      "Chumba hiki kimehifadhiwa na mtu mwingine. Sasisha upatikanaji.",
    ],
    room_blocked: [
      "This room is not available for booking.",
      "Chumba hiki hakipatikani kwa nafasi kwa sasa.",
    ],
    room_has_reservations: [
      "Room number and type cannot change after a reservation exists.",
      "Namba na aina ya chumba haviwezi kubadilishwa baada ya nafasi kuwepo.",
    ],
    room_not_ready: [
      "Housekeeping must mark the room ready before check-in.",
      "Usafi lazima uweke chumba tayari kabla ya kumpokea mgeni.",
    ],
    balance_due: [
      "Record the remaining balance before check-out.",
      "Andika malipo ya salio kabla ya kuondoka.",
    ],
    refund_required: [
      "A refund must be handled before cancelling this reservation.",
      "Shughulikia marejesho ya fedha kabla ya kughairi nafasi hii.",
    ],
    forbidden: [
      "Your staff role cannot perform this action.",
      "Jukumu lako haliruhusu hatua hii.",
    ],
    unauthorized: [
      "Your session expired. Sign in again.",
      "Muda wa kuingia umeisha. Ingia tena.",
    ],
    property_not_found: [
      "You do not have access to this property.",
      "Huna ufikiaji wa hoteli hii.",
    ],
    outside_stay_dates: [
      "Check-in is outside the reservation dates.",
      "Kuwasili kuko nje ya tarehe za nafasi hii.",
    ],
    invalid_status: [
      "The reservation has changed. Refresh and try again.",
      "Hali ya nafasi imebadilika. Sasisha kisha ujaribu tena.",
    ],
    invalid_exchange_rate: [
      "Enter a positive exchange rate with at most six decimal places.",
      "Weka kiwango chanya cha ubadilishaji chenye desimali zisizozidi sita.",
    ],
    invalid_amount: [
      "Enter a valid amount: whole TZS or at most two decimal places for USD/GBP.",
      "Weka kiasi sahihi: TZS nzima au desimali zisizozidi mbili kwa USD/GBP.",
    ],
    refund_currency_mismatch: [
      "Refunds must use the original payment's currency.",
      "Marejesho lazima yatumie sarafu ya malipo ya awali.",
    ],
    refund_rate_mismatch: [
      "Refunds use the exchange rate recorded with the original payment.",
      "Marejesho hutumia kiwango kilichohifadhiwa kwenye malipo ya awali.",
    ],
    request_key_reused: [
      "This request was already used with different details. Refresh before trying again.",
      "Ombi hili lilitumika kwa taarifa tofauti. Sasisha kabla ya kujaribu tena.",
    ],
    invalid_payment: [
      "The payment exceeds the outstanding balance.",
      "Malipo yanazidi salio lililobaki.",
    ],
    already_exists: [
      "This item already exists. Refresh and check before trying again.",
      "Taarifa hii tayari ipo. Sasisha na uhakiki kabla ya kujaribu tena.",
    ],
    refund_exceeds_payment: [
      "Refund exceeds the original payment.",
      "Marejesho yanazidi malipo ya awali.",
    ],
    reference_required: [
      "Enter the provider reference for this payment.",
      "Weka rejea ya mtoa huduma kwa malipo haya.",
    ],
    rate_changed: [
      "The rate changed. Send a new quote before confirming.",
      "Bei imebadilika. Tuma makadirio mapya kabla ya kuthibitisha.",
    ],
    minimum_stay: [
      "This rate has a minimum stay.",
      "Bei hii inahitaji idadi ya chini ya usiku.",
    ],
    rate_unavailable: [
      "No eligible rate is available.",
      "Hakuna bei inayopatikana.",
    ],
    publishing_disabled: [
      "Public publishing is awaiting approval.",
      "Uchapishaji wa umma unasubiri idhini.",
    ],
  };
  return (
    messages[code]?.[sw ? 1 : 0] ??
    (sw ? `Ombi halikufanikiwa (${code}).` : code.replaceAll("_", " "))
  );
}
