import { useState } from "react";
import { View, Pressable, ActivityIndicator } from "react-native";
import { ClerkProvider, useAuth, useClerk } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { DateField } from "@/ui/date-field";
import { Badge, Button, Card, Field, Notice, Row, Screen, Section, Title, Txt, usePalette } from "@/ui";
import { useHotel, useCopy } from "@/lib/store";
import { api, propertyPath, type FolioEntry, type Property, type Reservation, type Room } from "./api";
import StaffSignIn from "./SignIn";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 10000 } } });
const key = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
const swahiliSignIn = {
  locale: "sw-TZ",
  formButtonPrimary: "Endelea",
  formButtonPrimary__verify: "Thibitisha",
  formFieldLabel__emailAddress: "Barua pepe",
  formFieldInputPlaceholder__emailAddress: "Weka barua pepe yako",
  signIn: {
    start: { title: "Ingia kwenye {{applicationName}}", subtitle: "Karibu tena! Ingia ili uendelee" },
    emailCode: { title: "Angalia barua pepe yako", formTitle: "Msimbo wa uthibitishaji",
      subtitle: "ili kuendelea kwenye {{applicationName}}", resendButton: "Hujapokea msimbo? Tuma tena" },
  },
};
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date());
const plusDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
const tzs = (value: string | number) => `TZS ${new Intl.NumberFormat("en-TZ").format(Number(value))}`;

export function LiveStaffRoot() {
  const locale = useHotel((s) => s.locale);
  if (!key) return null;
  return (
    <ClerkProvider publishableKey={key} tokenCache={tokenCache}
      localization={locale === "sw" ? swahiliSignIn : undefined}>
      <QueryClientProvider client={queryClient}>
        <LiveStaffApp />
      </QueryClientProvider>
    </ClerkProvider>
  );
}

type Action = { path: string; method: "POST" | "PATCH"; body?: unknown; requestKey?: string };
function LiveStaffApp() {
  const c = usePalette(), t = useCopy(), locale = useHotel((s) => s.locale);
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const { signOut } = useClerk();
  const qc = useQueryClient();
  const [propertyId, setPropertyId] = useState("");
  const [tab, setTab] = useState<"stays" | "rooms">("stays");
  const [selectedId, setSelectedId] = useState("");
  const [newBooking, setNewBooking] = useState(false);
  const [newRoom, setNewRoom] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [roomId, setRoomId] = useState("");
  const [arrival, setArrival] = useState(today());
  const [departure, setDeparture] = useState(plusDays(today(), 1));
  const [adults, setAdults] = useState("2");
  const [roomNumber, setRoomNumber] = useState("");
  const [roomType, setRoomType] = useState("");
  const [roomRate, setRoomRate] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "bank_transfer" | "mobile_money" | "card_external">("cash");
  const [feedback, setFeedback] = useState("");
  const me = useQuery({
    queryKey: ["live-me", userId],
    queryFn: () => api<{ properties: Property[] }>(getToken, "/v1/me"),
    enabled: !!isSignedIn,
  });
  const property = me.data?.properties.find((item) => item.id === propertyId) ?? me.data?.properties[0];
  const base = property ? propertyPath(property.id) : "";
  const rooms = useQuery({
    queryKey: ["live-rooms", property?.id],
    queryFn: () => api<{ rooms: Room[] }>(getToken, `${base}/rooms`),
    enabled: !!property,
  });
  const canViewGuests = property && property.role !== "housekeeping";
  const from = today(), to = plusDays(from, 31);
  const stays = useQuery({
    queryKey: ["live-stays", property?.id, from, to],
    queryFn: () => api<{ reservations: Reservation[] }>(getToken, `${base}/reservations?from=${from}&to=${to}`),
    enabled: !!property && !!canViewGuests,
  });
  const folio = useQuery({
    queryKey: ["live-folio", property?.id, selectedId],
    queryFn: () => api<{ entries: FolioEntry[] }>(getToken, `${base}/reservations/${selectedId}/folio`),
    enabled: !!property && !!selectedId && !!canViewGuests,
  });
  const action = useMutation({
    mutationFn: ({ path, method, body, requestKey }: Action) => api(getToken, path, { method, body, requestKey }),
    onSuccess: () => {
      setFeedback(t("Saved. The team can see the update.", "Imehifadhiwa. Timu inaweza kuona mabadiliko."));
      void qc.invalidateQueries({ queryKey: ["live-rooms", property?.id] });
      void qc.invalidateQueries({ queryKey: ["live-stays", property?.id] });
      void qc.invalidateQueries({ queryKey: ["live-folio", property?.id] });
    },
    onError: (error) => setFeedback(error instanceof Error ? error.message : "The update failed."),
  });
  const run = (input: Action, after?: () => void) => {
    setFeedback("");
    action.mutate(input, { onSuccess: after });
  };
  if (!isLoaded) return <View style={{ flex: 1, justifyContent: "center" }}><ActivityIndicator color={c.ink} /></View>;
  if (!isSignedIn) return <StaffSignIn />;
  if (me.isPending) return <View style={{ flex: 1, justifyContent: "center" }}><ActivityIndicator color={c.ink} /></View>;
  if (me.error) return (
    <Screen><Title title={t("Connection problem", "Tatizo la muunganisho")} />
      <Notice error>{String(me.error)}</Notice><Button label={t("Try again", "Jaribu tena")} onPress={() => void me.refetch()} /></Screen>
  );
  if (!property) return (
    <Screen><Title title={t("Staff access pending", "Ufikiaji wa wafanyakazi unasubiri")}
      subtitle={t("Your account has no hotel assignment yet. Ask the hotel administrator to grant access.", "Akaunti yako haijapewa hoteli bado. Muombe msimamizi akupe ufikiaji.")} />
      <Button secondary label={t("Sign out", "Toka")} onPress={() => void signOut()} /></Screen>
  );
  const canDesk = ["owner", "manager", "front_desk"].includes(property.role);
  const canManage = ["owner", "manager"].includes(property.role);
  const canFinance = ["owner", "manager", "finance"].includes(property.role);
  const canHousekeep = ["owner", "manager", "housekeeping"].includes(property.role);
  const todayStays = stays.data?.reservations ?? [];
  const roomItems = rooms.data?.rooms ?? [];
  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flex: 1 }}><Title title={property.name} subtitle={property.jurisdiction === "zanzibar" ? "Zanzibar" : "Tanzania Mainland"} /></View>
        <Pressable accessibilityRole="button" onPress={() => void signOut()} style={{ minHeight: 44, justifyContent: "center" }}>
          <Txt size={13} muted>{t("Sign out", "Toka")}</Txt>
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["en", "sw"] as const).map((value) => (
          <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: locale === value }}
            onPress={() => useHotel.getState().setLocale(value)}
            style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: "center", borderRadius: 12,
              backgroundColor: locale === value ? c.ink : c.soft }}>
            <Txt size={13} style={{ color: locale === value ? c.inverse : c.ink }}>{value === "en" ? "English" : "Kiswahili"}</Txt>
          </Pressable>
        ))}
      </View>
      {me.data && me.data.properties.length > 1 && (
        <Card><Section title={t("Properties", "Hoteli")} />
          {me.data.properties.map((item) => <Row key={item.id} title={item.name} subtitle={item.jurisdiction}
            onPress={() => { setPropertyId(item.id); setSelectedId(""); }} />)}</Card>
      )}
      {!!feedback && <Notice error={!feedback.startsWith("Saved") && !feedback.startsWith("Imehifadhiwa")}>{feedback}</Notice>}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["stays", "rooms"] as const).map((value) => (
          <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }}
            onPress={() => { setTab(value); setSelectedId(""); }}
            style={{ flex: 1, minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center",
              backgroundColor: tab === value ? c.ink : c.soft }}>
            <Txt weight="600" style={{ color: tab === value ? c.inverse : c.ink }}>
              {value === "stays" ? t("Reservations", "Nafasi") : t("Rooms", "Vyumba")}
            </Txt>
          </Pressable>
        ))}
      </View>
      {tab === "stays" && !canViewGuests && <Notice>{t("Your role can manage room readiness from Rooms.", "Jukumu lako linaweza kusimamia hali ya vyumba kwenye Vyumba.")}</Notice>}
      {tab === "stays" && canViewGuests && (
        <View style={{ gap: 20 }}>
          <Section title={t("Next 30 days", "Siku 30 zijazo")} action={canDesk ? t("New reservation", "Nafasi mpya") : undefined}
            onPress={() => setNewBooking((v) => !v)} />
          {newBooking && canDesk && (
            <Card>
              <Txt size={20} weight="600">{t("New reservation", "Nafasi mpya")}</Txt>
              <Field label={t("Guest name", "Jina la mgeni")} value={guestName} onChangeText={setGuestName} />
              <Field label={t("Email (optional)", "Barua pepe (si lazima)")} value={guestEmail} onChangeText={setGuestEmail}
                keyboardType="email-address" autoCapitalize="none" />
              <Txt size={13} weight="600">{t("Room", "Chumba")}</Txt>
              {roomItems.map((room) => <Pressable key={room.id} onPress={() => setRoomId(room.id)}
                accessibilityRole="radio" accessibilityState={{ checked: roomId === room.id }}
                style={{ padding: 12, borderWidth: 1, borderColor: roomId === room.id ? c.ink : c.line, borderRadius: 12 }}>
                <Txt>{room.number} · {room.room_type} · {tzs(room.nightly_rate_tzs)}</Txt>
              </Pressable>)}
              <DateField label={t("Arrival", "Kuwasili")} value={arrival} onChange={setArrival} />
              <DateField label={t("Departure", "Kuondoka")} value={departure} onChange={setDeparture} />
              <Field label={t("Adults", "Watu wazima")} value={adults} onChangeText={setAdults} keyboardType="number-pad" />
              <Button label={t("Reserve room", "Weka nafasi")} loading={action.isPending}
                disabled={!roomId || !guestName.trim()}
                onPress={() => run({ path: `${base}/reservations`, method: "POST", requestKey: Crypto.randomUUID(),
                  body: { room_id: roomId, guest_name: guestName, guest_email: guestEmail || null, arrival, departure,
                    adults: Number(adults), source: "direct", guest_locale: locale } },
                  () => { setNewBooking(false); setGuestName(""); setGuestEmail(""); })} />
            </Card>
          )}
          {stays.isPending && <ActivityIndicator color={c.ink} />}
          {stays.error && <Notice error>{String(stays.error)}</Notice>}
          {!stays.isPending && !todayStays.length && (
            <Card><Txt weight="600">{t("No reservations in this period", "Hakuna nafasi katika kipindi hiki")}</Txt>
              <Txt muted>{t("Add your first reservation when the room list is ready.", "Ongeza nafasi ya kwanza baada ya kuandaa orodha ya vyumba.")}</Txt></Card>
          )}
          {todayStays.map((stay) => (
            <Card key={stay.id}>
              <Pressable accessibilityRole="button" onPress={() => setSelectedId(selectedId === stay.id ? "" : stay.id)}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
                  <View style={{ flex: 1 }}><Txt size={18} weight="600">{stay.guest_name}</Txt>
                    <Txt muted size={13}>{stay.arrival.slice(0, 10)} → {stay.departure.slice(0, 10)} · {t("Room", "Chumba")} {stay.room_number}</Txt></View>
                  <Badge>{stay.status}</Badge>
                </View>
              </Pressable>
              {selectedId === stay.id && (
                <View style={{ gap: 16 }}>
                  <Txt weight="600">{t("Balance", "Salio")}: {tzs(stay.balance_tzs)}</Txt>
                  {canDesk && stay.status === "reserved" && <Button label={t("Check in", "Ingiza mgeni")}
                    loading={action.isPending} onPress={() => run({ path: `${base}/reservations/${stay.id}/check-in`, method: "POST" })} />}
                  {canDesk && stay.status === "inhouse" && <Button label={t("Check out", "Toa mgeni")}
                    loading={action.isPending} onPress={() => run({ path: `${base}/reservations/${stay.id}/check-out`, method: "POST" })} />}
                  <Section title={t("Folio", "Hesabu ya mgeni")} />
                  {folio.data?.entries.map((entry) => <Row key={entry.id} title={entry.description}
                    subtitle={entry.kind.replaceAll("_", " ")} after={<Txt>{tzs(entry.amount_tzs)}</Txt>} />)}
                  {canFinance && Number(stay.balance_tzs) > 0 && ["reserved", "inhouse"].includes(stay.status) && (
                    <View style={{ gap: 12 }}>
                      <Field label={t("Payment received (TZS)", "Malipo yaliyopokelewa (TZS)")}
                        value={paymentAmount} onChangeText={setPaymentAmount} keyboardType="number-pad" />
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        {(["cash", "bank_transfer", "mobile_money", "card_external"] as const).map((method) =>
                          <Pressable key={method} accessibilityRole="radio" accessibilityState={{ checked: paymentMethod === method }}
                            onPress={() => setPaymentMethod(method)}
                            style={{ minHeight: 44, padding: 10, borderRadius: 8, backgroundColor: paymentMethod === method ? c.ink : c.soft }}>
                            <Txt size={12} style={{ color: paymentMethod === method ? c.inverse : c.ink }}>{method.replaceAll("_", " ")}</Txt>
                          </Pressable>)}
                      </View>
                      <Button label={t("Record external payment", "Andika malipo ya nje")} loading={action.isPending}
                        disabled={!Number.isSafeInteger(Number(paymentAmount)) || Number(paymentAmount) <= 0}
                        onPress={() => run({ path: `${base}/reservations/${stay.id}/payments`, method: "POST",
                          requestKey: Crypto.randomUUID(), body: { amount_tzs: Number(paymentAmount), method: paymentMethod } },
                          () => setPaymentAmount(""))} />
                    </View>
                  )}
                </View>
              )}
            </Card>
          ))}
        </View>
      )}
      {tab === "rooms" && (
        <View style={{ gap: 20 }}>
          <Section title={t("Room readiness", "Hali ya vyumba")} action={canManage ? t("Add room", "Ongeza chumba") : undefined}
            onPress={() => setNewRoom((v) => !v)} />
          {newRoom && canManage && <Card>
            <Field label={t("Room number", "Namba ya chumba")} value={roomNumber} onChangeText={setRoomNumber} />
            <Field label={t("Room type", "Aina ya chumba")} value={roomType} onChangeText={setRoomType} />
            <Field label={t("Nightly rate (TZS)", "Bei kwa usiku (TZS)")} value={roomRate} onChangeText={setRoomRate} keyboardType="number-pad" />
            <Button label={t("Add room", "Ongeza chumba")} loading={action.isPending}
              disabled={!roomNumber.trim() || !roomType.trim() || Number(roomRate) <= 0}
              onPress={() => run({ path: `${base}/rooms`, method: "POST",
                body: { number: roomNumber, room_type: roomType, nightly_rate_tzs: Number(roomRate) } },
                () => { setNewRoom(false); setRoomNumber(""); setRoomType(""); setRoomRate(""); })} />
          </Card>}
          {rooms.isPending && <ActivityIndicator color={c.ink} />}
          {rooms.error && <Notice error>{String(rooms.error)}</Notice>}
          {!rooms.isPending && !roomItems.length && <Card><Txt>{t("No rooms configured yet.", "Hakuna vyumba vilivyoongezwa bado.")}</Txt></Card>}
          {roomItems.map((room) => <Card key={room.id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <View><Txt size={20} weight="600">{room.number}</Txt><Txt muted>{room.room_type} · {tzs(room.nightly_rate_tzs)}</Txt></View>
              <Badge>{room.housekeeping_status}</Badge>
            </View>
            {!!room.blocked_reason && <Notice error>{room.blocked_reason}</Notice>}
            {canHousekeep && <View style={{ flexDirection: "row", gap: 8 }}>
              {(["ready", "dirty", "inspect"] as const).map((status) => (
                <Pressable key={status} accessibilityRole="button" onPress={() => run({ path: `${base}/rooms/${room.id}`,
                  method: "PATCH", body: { housekeeping_status: status } })}
                  style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: "center", borderRadius: 8,
                    backgroundColor: room.housekeeping_status === status ? c.ink : c.soft }}>
                  <Txt size={12} style={{ color: room.housekeeping_status === status ? c.inverse : c.ink }}>{status}</Txt>
                </Pressable>
              ))}
            </View>}
          </Card>)}
        </View>
      )}
    </Screen>
  );
}
