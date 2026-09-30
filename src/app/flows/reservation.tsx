import { DateField } from "@/ui/date-field";
import { useDraftGuard } from "@/lib/use-draft-guard";
import { useRef, useState } from "react";
import { View, Pressable } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useHotel, useCopy, useHotelText } from "@/lib/store";
import { TODAY, available, nights, money } from "@/lib/domain";
import {
  Screen,
  Label,
  Txt,
  Field,
  Button,
  Card,
  Notice,
  Badge,
  Empty,
  usePalette,
} from "@/ui";
export default function Reservation() {
  const t = useCopy();
  const hotelText = useHotelText();
  const guard = useDraftGuard();
  const c = usePalette();
  const property = useHotel((s) => s.property);
  const rooms = useHotel((s) => s.rooms).filter((r) => r.property === property);
  const stays = useHotel((s) => s.stays);
  const locale = useHotel((s) => s.locale);
  const params = useLocalSearchParams<{ room?: string }>();
  const [arrival, setArrival] = useState(TODAY);
  const [departure, setDeparture] = useState("2026-10-02");
  const [roomId, setRoomId] = useState(params.room ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const details = useRef({ name: "", email: "" });
  const submitted = useRef(false);
  const room = rooms.find((r) => r.id === roomId);
  const candidates = rooms.filter((r) =>
    available(r, arrival, departure, stays),
  );
  function save() {
    if (submitted.current) return;
    const result = useHotel.getState().addStay({
      property,
      name: details.current.name,
      email: details.current.email,
      room: roomId,
      arrival,
      departure,
      adults: 2,
      status: "reserved",
      source: "Direct",
      rate: room?.rate ?? 0,
      paid: 0,
      extras: 0,
      language: locale,
    });
    if (result.error) {
      const messages: Record<string, string> = {
        name: t("Enter the guest’s full name.", "Weka jina kamili la mgeni."),
        email: t(
          "Enter a valid email or leave it blank.",
          "Weka barua pepe sahihi au acha wazi.",
        ),
        dates: t(
          "Use valid YYYY-MM-DD dates, with departure after arrival.",
          "Tumia tarehe sahihi YYYY-MM-DD; kuondoka baada ya kuwasili.",
        ),
        availability: t(
          "Choose an available room for these dates.",
          "Chagua chumba kinachopatikana kwa tarehe hizi.",
        ),
      };
      setError(messages[result.error]);
      return;
    }
    submitted.current = true;
    guard.saved();
    setBusy(true);
    router.dismissTo(`/stay/${result.id}`);
  }
  return (
    <Screen>
      {guard.dialog}
      <Label>
        {t("Make someone feel expected.", "Mfanye mgeni ajihisi anatarajiwa.")}
      </Label>
      <Field
        label={t("Guest name", "Jina la mgeni")}
        placeholder="e.g. Neema Ally"
        autoComplete="name"
        textContentType="name"
        onChangeText={(v) => {
          guard.changed();
          details.current.name = v;
        }}
      />
      <Field
        label={t("Email · optional", "Barua pepe · si lazima")}
        placeholder="guest@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        onChangeText={(v) => {
          guard.changed();
          details.current.email = v;
        }}
      />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <DateField
            label={t("Arrival", "Kuwasili")}
            value={arrival}
            onChange={(v) => {
              guard.changed();
              setArrival(v);
              setRoomId("");
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <DateField
            label={t("Departure", "Kuondoka")}
            value={departure}
            onChange={(v) => {
              guard.changed();
              setDeparture(v);
              setRoomId("");
            }}
          />
        </View>
      </View>
      <View style={{ gap: 12 }}>
        <Label>
          {t("Choose a room · 2 guests", "Chagua chumba · Wageni 2")}
        </Label>
        {candidates.length ? (
          candidates.map((r) => (
            <Pressable
              key={r.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: roomId === r.id }}
              onPress={() => {
                guard.changed();
                setRoomId(r.id);
              }}
              style={{
                padding: 16,
                borderWidth: 1,
                borderColor: roomId === r.id ? c.ink : c.line,
                borderRadius: 12,
                backgroundColor: roomId === r.id ? c.soft : c.card,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <Txt weight="600">
                  {r.number} · {hotelText(r.type)}
                </Txt>
                <Txt size={12} muted>
                  TZS {money(r.rate, locale)} / {t("night", "usiku")}
                </Txt>
              </View>
              <Badge>
                {roomId === r.id
                  ? t("Selected", "Kimechaguliwa")
                  : r.cleaning === "ready"
                    ? t("Ready", "Tayari")
                    : t("To prepare", "Kuandaa")}
              </Badge>
            </Pressable>
          ))
        ) : (
          <Empty
            title={t(
              "No rooms for these dates",
              "Hakuna chumba kwa tarehe hizi",
            )}
            body={t(
              "Try a different arrival or departure.",
              "Jaribu tarehe nyingine.",
            )}
          />
        )}
      </View>
      {room && (
        <Card>
          <Label>{t("Your reservation", "Nafasi yako")}</Label>
          <Txt size={28} weight="600">
            TZS {money(nights(arrival, departure) * room.rate, locale)}
          </Txt>
          <Txt size={13} muted>
            {nights(arrival, departure)}{" "}
            {t(
              "nights · room charges · sample rate",
              "usiku · gharama ya chumba · bei ya mfano",
            )}
          </Txt>
        </Card>
      )}
      {!!error && <Notice error>{error}</Notice>}
      <Button
        loading={busy}
        label={t("Create reservation", "Weka nafasi")}
        onPress={save}
      />
      <Txt size={12} muted>
        {t(
          "Creates a reservation in this sample workspace. No payment is collected.",
          "Inaweka nafasi katika mfano huu. Hakuna malipo yanayotozwa.",
        )}
      </Txt>
    </Screen>
  );
}
