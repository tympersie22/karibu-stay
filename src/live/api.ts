export type Property = {
  id: string;
  name: string;
  jurisdiction: "mainland" | "zanzibar";
  default_locale: "en" | "sw";
  role: "owner" | "manager" | "front_desk" | "housekeeping" | "finance";
};
export type Room = {
  id: string;
  number: string;
  room_type: string;
  nightly_rate_tzs: string;
  housekeeping_status: "ready" | "dirty" | "inspect";
  blocked_reason: string | null;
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
  kind: "room_charge" | "extra_charge" | "payment" | "adjustment";
  amount_tzs: string;
  description: string;
  payment_method: string | null;
  external_reference: string | null;
  created_at: string;
};

export function propertyPath(propertyId: string) {
  return `/v1/properties/${encodeURIComponent(propertyId)}`;
}

export async function api<T>(
  getToken: () => Promise<string | null>,
  path: string,
  options: { method?: "GET" | "POST" | "PATCH"; body?: unknown; requestKey?: string } = {},
): Promise<T> {
  const token = await getToken();
  if (!token) throw new Error("Your session expired. Sign in again.");
  const base = process.env.EXPO_PUBLIC_API_URL;
  if (!base) throw new Error("The live API is not configured.");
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
  if (!response.ok) throw new Error(translateError(result.error || `HTTP ${response.status}`));
  return result as T;
}
function translateError(code: string) {
  const messages: Record<string, string> = {
    room_unavailable: "That room was booked by someone else. Refresh availability.",
    room_blocked: "The room is blocked for maintenance.",
    room_not_ready: "Housekeeping must mark the room ready before check-in.",
    balance_due: "Record the remaining balance before check-out.",
    refund_required: "A refund must be handled before cancelling this reservation.",
    forbidden: "Your staff role cannot perform this action.",
    unauthorized: "Your session expired. Sign in again.",
    property_not_found: "You do not have access to this property.",
    outside_stay_dates: "Check-in is outside the reservation dates.",
    invalid_status: "The reservation has changed. Refresh and try again.",
    invalid_payment: "The payment exceeds the outstanding balance.",
  };
  return messages[code] ?? code.replaceAll("_", " ");
}
