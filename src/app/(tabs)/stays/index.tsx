import { dateLabel } from "@/lib/localization";
import { useState } from "react";
import { View, Pressable } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useCopy, useHotel, useHotelText } from "@/lib/store";
import { TODAY, money, balance } from "@/lib/domain";
import {
  Txt,
  Field,
  Button,
  Badge,
  Title,
  Label,
  Empty,
  usePalette,
} from "@/ui";
export default function Stays() {
  const t = useCopy();
  const hotelText = useHotelText();
  const c = usePalette();
  const [filter, setFilter] = useState(0);
  const [search, setSearch] = useState("");
  const property = useHotel((s) => s.property);
  const stays = useHotel((s) => s.stays);
  const rooms = useHotel((s) => s.rooms);
  const locale = useHotel((s) => s.locale);
  const data = stays.filter(
    (s) =>
      s.property === property &&
      s.name.toLowerCase().includes(search.toLowerCase()) &&
      (filter === 0
        ? !["departed", "cancelled"].includes(s.status)
        : filter === 1
          ? s.arrival === TODAY && s.status === "reserved"
          : filter === 2
            ? s.status === "inhouse"
            : s.status === "departed"),
  );
  const labels = [
    t("Upcoming & current", "Sasa na zijazo"),
    t("Arrivals", "Wanaowasili"),
    t("In-house", "Waliopo"),
    t("Past", "Waliopita"),
  ];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlashList
        data={data}
        keyExtractor={(s) => s.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
        ListHeaderComponent={
          <View style={{ gap: 20, marginBottom: 20 }}>
            {process.env.EXPO_OS === "web" && (
              <Title
                title={t("Stays", "Wageni")}
                subtitle={t(
                  "Every arrival is a new beginning.",
                  "Kila ujio ni mwanzo mpya.",
                )}
              />
            )}
            <Button
              label={t("New reservation", "Nafasi mpya")}
              icon="plus"
              onPress={() => router.push("/flows/reservation")}
            />
            <Field
              label={t("Find a guest", "Tafuta mgeni")}
              placeholder={t("Search by name", "Tafuta kwa jina")}
              onChangeText={setSearch}
              autoCorrect={false}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {labels.map((label, i) => (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: filter === i }}
                  onPress={() => setFilter(i)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                    minHeight: 44,
                    borderRadius: 999,
                    backgroundColor: filter === i ? c.ink : c.soft,
                  }}
                >
                  <Txt
                    size={12}
                    style={{ color: filter === i ? c.inverse : c.muted }}
                  >
                    {label}
                  </Txt>
                </Pressable>
              ))}
            </View>
            <Label>
              {data.length} {t("stays", "wageni")}
            </Label>
          </View>
        }
        ListEmptyComponent={
          <Empty
            title={t("A little quiet here", "Kuna utulivu hapa")}
            body={t(
              "Try a different name or create a reservation.",
              "Jaribu jina jingine au weka nafasi mpya.",
            )}
          />
        }
        renderItem={({ item: s }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/stay/${s.id}`)}
            style={({ pressed }) => ({
              padding: 20,
              backgroundColor: pressed ? c.soft : c.card,
              borderRadius: 20,
              marginBottom: 12,
              gap: 14,
            })}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <Txt size={18} weight="600" style={{ flex: 1 }}>
                {s.name}
              </Txt>
              <Badge>
                {s.status === "inhouse"
                  ? t("In-house", "Yupo")
                  : s.status === "departed"
                    ? t("Departed", "Ameondoka")
                    : t("Expected", "Anatarajiwa")}
              </Badge>
            </View>
            <Txt size={13} muted>
              {t("Room", "Chumba")} {rooms.find((r) => r.id === s.room)?.number}{" "}
              · {dateLabel(s.arrival, locale, true)} —{" "}
              {dateLabel(s.departure, locale, true)}
            </Txt>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <Txt size={12} muted>
                {hotelText(s.source)}
              </Txt>
              <Txt size={12}>
                {balance(s)
                  ? `TZS ${money(balance(s), locale)} ${t("due", "deni")}`
                  : t("Paid in full", "Amelipa yote")}
              </Txt>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}
