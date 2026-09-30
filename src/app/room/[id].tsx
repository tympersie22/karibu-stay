import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { useHotel, useCopy, useHotelText } from "@/lib/store";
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
  usePalette,
} from "@/ui";
export default function RoomDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useCopy();
  const hotelText = useHotelText();
  const c = usePalette();
  const room = useHotel((s) => s.rooms.find((r) => r.id === id));
  const stay = useHotel((s) =>
    s.stays.find((st) => st.room === id && st.status === "inhouse"),
  );
  const [note, setNote] = useState("");
  if (!room)
    return (
      <Screen>
        <Empty
          title={t("Room not found", "Chumba hakipo")}
          body={t(
            "Return to Rooms and try again.",
            "Rudi kwenye Vyumba ujaribu tena.",
          )}
        />
      </Screen>
    );
  const status = room.blocked
    ? t("Maintenance block", "Kimezuiwa kwa matengenezo")
    : room.cleaning === "ready"
      ? t("Ready for guests", "Tayari kwa wageni")
      : t("Preparation needed", "Kinahitaji maandalizi");
  return (
    <Screen>
      <View style={{ gap: 12 }}>
        <Label>{hotelText(room.type)}</Label>
        <Title title={`${t("Room", "Chumba")} ${room.number}`} />
        <Badge solid={room.blocked}>{status}</Badge>
      </View>
      {!!note && <Notice>{note}</Notice>}
      <Card>
        <Label>{t("Three things that matter", "Mambo matatu muhimu")}</Label>
        <Row
          title={t("Occupancy", "Ukaaji")}
          subtitle={stay ? stay.name : t("Vacant", "Wazi")}
          last
        />
        <Row
          title={t("Housekeeping", "Usafi")}
          subtitle={
            room.cleaning === "ready"
              ? t("Clean & inspected", "Kimesafishwa na kukaguliwa")
              : room.cleaning === "dirty"
                ? t("Cleaning required", "Kinahitaji kusafishwa")
                : t("Ready for inspection", "Tayari kwa ukaguzi")
          }
          last
        />
        <Row
          title={t("Engineering", "Matengenezo")}
          subtitle={
            room.blocked
              ? room.repairDone
                ? t(
                    "Repair done · release pending",
                    "Kimerekebishwa · ruhusu matumizi",
                  )
                : t(
                    "AC leaking · assigned to Juma",
                    "AC inavuja · Juma amekabidhiwa",
                  )
              : t("No blocking issues", "Hakuna tatizo linalozuia")
          }
          last
        />
      </Card>
      {room.blocked && (
        <Card style={{ backgroundColor: c.soft }}>
          <Label>{t("Work order · WO-204", "Kazi · WO-204")}</Label>
          <Txt size={20} weight="600">
            {t("A cool room, a better stay.", "Chumba chenye hewa nzuri.")}
          </Txt>
          <Txt size={14} muted>
            {t(
              "Repair the AC leak, test the unit, and inspect the room before releasing it.",
              "Rekebisha uvujaji, jaribu kiyoyozi na kagua chumba kabla ya kuruhusu matumizi.",
            )}
          </Txt>
          <Button
            secondary
            disabled={room.repairDone}
            label={
              room.repairDone
                ? t("Repair completed", "Matengenezo yamekamilika")
                : t("Mark repair complete", "Weka matengenezo yamekamilika")
            }
            onPress={() => {
              useHotel.getState().updateRoom(id, { repairDone: true });
              setNote(
                t(
                  "Repair recorded. Inspection is still required.",
                  "Matengenezo yamerekodiwa. Ukaguzi bado unahitajika.",
                ),
              );
            }}
          />
        </Card>
      )}
      {room.cleaning === "dirty" && (
        <Button
          label={t("Mark cleaned", "Weka kimesafishwa")}
          onPress={() => {
            useHotel.getState().updateRoom(id, { cleaning: "inspect" });
            setNote(
              t(
                "Cleaning recorded. A supervisor can now inspect.",
                "Usafi umerekodiwa. Msimamizi anaweza kukagua.",
              ),
            );
          }}
        />
      )}
      {room.cleaning === "inspect" && (
        <Button
          label={t("Pass room inspection", "Thibitisha ukaguzi")}
          onPress={() => {
            useHotel.getState().updateRoom(id, { cleaning: "ready" });
            setNote(
              t(
                "Inspection passed. Engineering blocks are checked separately.",
                "Ukaguzi umefaulu. Vizuizi vya matengenezo vinakaguliwa kando.",
              ),
            );
          }}
        />
      )}
      {room.blocked && (
        <Button
          label={t("Release room", "Ruhusu chumba kitumike")}
          disabled={!room.repairDone || room.cleaning !== "ready"}
          onPress={() => {
            if (useHotel.getState().releaseRoom(id))
              setNote(
                t(
                  "Room released. It is ready for your next guest.",
                  "Chumba kimeruhusiwa. Kiko tayari kwa mgeni.",
                ),
              );
          }}
        />
      )}
      {stay && (
        <Button
          secondary
          label={t("View guest stay", "Ona ukaaji wa mgeni")}
          onPress={() => router.push(`/stay/${stay.id}`)}
        />
      )}
      <Notice>
        {t(
          "A room is released only when the repair and required inspection are complete.",
          "Chumba kinaruhusiwa baada ya matengenezo na ukaguzi kukamilika.",
        )}
      </Notice>
    </Screen>
  );
}
