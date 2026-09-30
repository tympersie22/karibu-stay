import { dateLabel } from "@/lib/localization";
import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { useHotel, useCopy, useHotelText } from "@/lib/store";
import { nights, total, balance, money } from "@/lib/domain";
import {
  Screen,
  Title,
  Txt,
  Card,
  Label,
  Row,
  Button,
  Badge,
  Notice,
  Empty,
  Divider,
} from "@/ui";
export default function StayDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useCopy();
  const hotelText = useHotelText();
  const locale = useHotel((s) => s.locale);
  const s = useHotel((st) => st.stays.find((s) => s.id === id));
  const room = useHotel((st) => st.rooms.find((r) => r.id === s?.room));
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  if (!s || !room)
    return (
      <Screen>
        <Empty
          title={t("Stay not found", "Nafasi haipo")}
          body={t(
            "Return to Stays and select a guest.",
            "Rudi kwenye Wageni na uchague mgeni.",
          )}
        />
      </Screen>
    );
  function action(kind: "in" | "out") {
    const e =
      kind === "in"
        ? useHotel.getState().checkIn(id)
        : useHotel.getState().checkOut(id);
    setError(!!e);
    setMessage(
      e === "occupied"
        ? t(
            "The previous guest is still checked in. Complete their checkout and room preparation first.",
            "Mgeni wa awali bado yupo. Kamilisha kuondoka kwake na maandalizi ya chumba kwanza.",
          )
        : e === "room"
          ? t(
              "This room is not ready. Complete preparation in Rooms first.",
              "Chumba hakiko tayari. Kamilisha maandalizi kwanza.",
            )
          : e === "balance"
            ? t(
                "Settle the outstanding balance before check-out.",
                "Maliza deni kabla ya kuondoka.",
              )
            : e
              ? t(
                  "This action is not available for these stay dates or status.",
                  "Hatua hii haipatikani kwa tarehe au hali hii.",
                )
              : kind === "in"
                ? t(
                    "Checked in. A warm welcome awaits.",
                    "Amesajiliwa. Karibu kwa ukarimu.",
                  )
                : t(
                    "Checked out. Housekeeping has a new room to prepare.",
                    "Ameondoka. Chumba kinahitaji kuandaliwa upya.",
                  ),
    );
  }
  return (
    <Screen>
      <Label>
        {s.id} · {hotelText(s.source)}
      </Label>
      <Title
        title={s.name}
        subtitle={`${t("Room", "Chumba")} ${room.number} · ${hotelText(room.type)}`}
      />
      <Badge>
        {s.status === "reserved"
          ? t("Expected", "Anatarajiwa")
          : s.status === "inhouse"
            ? t("In-house", "Yupo")
            : t("Departed", "Ameondoka")}
      </Badge>
      {!!message && <Notice error={error}>{message}</Notice>}
      <Card>
        <View style={{ flexDirection: "row", gap: 24 }}>
          <View style={{ flex: 1, gap: 6 }}>
            <Label>{t("Arrival", "Kuwasili")}</Label>
            <Txt weight="600">{dateLabel(s.arrival, locale)}</Txt>
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Label>{t("Departure", "Kuondoka")}</Label>
            <Txt weight="600">{dateLabel(s.departure, locale)}</Txt>
          </View>
        </View>
        <Divider />
        <Txt size={14} muted>
          {nights(s.arrival, s.departure)} {t("nights", "usiku")} · {s.adults}{" "}
          {t("guests", "wageni")} ·{" "}
          {s.language === "sw" ? "Kiswahili" : "English"}
        </Txt>
      </Card>
      <View>
        <Label>{t("Guest folio · TZS", "Akaunti ya mgeni · TZS")}</Label>
        <Row
          title={t("Room charges", "Gharama za chumba")}
          after={<Txt>{money(total(s) - s.extras, locale)}</Txt>}
        />
        <Row
          title={t("Extras & experiences", "Huduma na matembezi")}
          after={<Txt>{money(s.extras, locale)}</Txt>}
        />
        <Row
          title={t("Payments recorded", "Malipo yaliyorekodiwa")}
          after={<Txt>{money(s.paid, locale)}</Txt>}
        />
        <Row
          title={t("Balance due", "Salio la kulipa")}
          after={
            <Txt size={22} weight="600">
              {money(balance(s), locale)}
            </Txt>
          }
          last
        />
      </View>
      {s.status === "reserved" && (
        <Button
          label={t("Check in guest", "Sajili kuwasili")}
          onPress={() => action("in")}
        />
      )}
      {s.status === "inhouse" && (
        <Button
          label={t("Check out guest", "Sajili kuondoka")}
          onPress={() => action("out")}
        />
      )}
      {balance(s) > 0 && (
        <Button
          secondary
          label={t("Record a payment", "Rekodi malipo")}
          onPress={() =>
            router.push({ pathname: "/flows/payment", params: { id } })
          }
        />
      )}
      {s.status !== "departed" && (
        <Button
          secondary
          label={t("Add an experience", "Ongeza huduma")}
          onPress={() =>
            router.push({ pathname: "/flows/upsell", params: { id } })
          }
        />
      )}
      <Row
        title={t("Room readiness", "Utayari wa chumba")}
        subtitle={
          room.blocked
            ? t("Maintenance block", "Kimezuiwa kwa matengenezo")
            : room.cleaning === "ready"
              ? t("Clean & inspected", "Kimesafishwa na kukaguliwa")
              : t("Preparation needed", "Kinahitaji maandalizi")
        }
        onPress={() => router.push(`/room/${room.id}`)}
        last
      />
      <Notice>
        {t(
          "Sample folio. Recording a payment here does not charge a card or mobile wallet.",
          "Akaunti ya mfano. Kurekodi hapa hakutozi kadi au simu.",
        )}
      </Notice>
    </Screen>
  );
}
