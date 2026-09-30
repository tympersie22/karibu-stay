import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { useState } from "react";
import { useHotel, useCopy, useHotelText } from "@/lib/store";
import { Screen, Title, Txt, Card, Badge, Label, usePalette, Icon } from "@/ui";
export default function Rooms() {
  const t = useCopy();
  const hotelText = useHotelText();
  const c = usePalette();
  const property = useHotel((s) => s.property);
  const rooms = useHotel((s) => s.rooms).filter((r) => r.property === property);
  const stays = useHotel((s) => s.stays);
  const [onlyNeeds, setOnlyNeeds] = useState(false);
  const ready = rooms.filter(
    (r) => r.cleaning === "ready" && !r.blocked,
  ).length;
  return (
    <Screen>
      {process.env.EXPO_OS === "web" && <Title title={t("Rooms", "Vyumba")} />}
      <Card style={{ backgroundColor: c.soft }}>
        <Label>{t("Room to welcome", "Nafasi ya kuwakaribisha")}</Label>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          <Txt size={46} weight="600" style={{ letterSpacing: -2 }}>
            {ready}
          </Txt>
          <Txt muted>
            / {rooms.length} {t("prepared", "vimeandaliwa")}
          </Txt>
        </View>
        <Txt size={13} muted>
          {t(
            "Clean, inspected and free of maintenance blocks. Occupancy is shown separately.",
            "Visafi, vimekaguliwa na havijazuiwa kwa matengenezo. Ukaaji unaonyeshwa kando.",
          )}
        </Txt>
      </Card>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[
          t("All rooms", "Vyumba vyote"),
          t("Needs attention", "Vinahitaji umakini"),
        ].map((label, i) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            onPress={() => setOnlyNeeds(i === 1)}
            style={{
              backgroundColor: onlyNeeds === (i === 1) ? c.ink : c.soft,
              minHeight: 44,
              paddingVertical: 12,
              paddingHorizontal: 16,
              borderRadius: 999,
            }}
          >
            <Txt
              size={12}
              style={{ color: onlyNeeds === (i === 1) ? c.inverse : c.muted }}
            >
              {label}
            </Txt>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {rooms
          .filter((r) => !onlyNeeds || r.blocked || r.cleaning !== "ready")
          .map((r) => {
            const guest = stays.find(
              (s) => s.room === r.id && s.status === "inhouse",
            );
            return (
              <Pressable
                key={r.id}
                accessibilityRole="button"
                accessibilityLabel={`${t("Room", "Chumba")} ${r.number}`}
                onPress={() => router.push(`/room/${r.id}`)}
                style={({ pressed }) => ({
                  width: "47.8%",
                  flexGrow: 1,
                  backgroundColor: pressed ? c.soft : c.card,
                  borderRadius: 20,
                  borderWidth: r.blocked ? 1 : 0,
                  borderColor: c.ink,
                  padding: 20,
                  gap: 14,
                })}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <Txt size={28} weight="600">
                    {r.number}
                  </Txt>
                  <Icon
                    name={r.blocked ? "wrench" : "bed.double"}
                    web={r.blocked ? "build" : "bed"}
                    size={20}
                  />
                </View>
                <Txt size={12} muted>
                  {hotelText(r.type)}
                </Txt>
                <Badge solid={r.blocked}>
                  {r.blocked
                    ? t("Blocked", "Kimezuiwa")
                    : r.cleaning === "ready"
                      ? t("Ready", "Tayari")
                      : r.cleaning === "dirty"
                        ? t("To clean", "Kusafisha")
                        : t("Inspect", "Kagua")}
                </Badge>
                <Txt size={11} muted numberOfLines={1}>
                  {guest ? guest.name : t("Vacant", "Wazi")}
                </Txt>
              </Pressable>
            );
          })}
      </View>
    </Screen>
  );
}
