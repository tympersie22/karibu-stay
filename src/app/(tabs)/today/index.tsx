import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { useCopy, useHotel, useHotelText } from "@/lib/store";
import { properties, TODAY, money, balance } from "@/lib/domain";
import {
  Screen,
  Txt,
  Card,
  Label,
  Section,
  Row,
  Button,
  Doorway,
  Badge,
  Title,
  Demo,
  usePalette,
} from "@/ui";
export default function Today() {
  const t = useCopy();
  const hotelText = useHotelText();
  const c = usePalette();
  const property = useHotel((s) => s.property);
  const rooms = useHotel((s) => s.rooms).filter((r) => r.property === property);
  const stays = useHotel((s) => s.stays).filter((s) => s.property === property);
  const locale = useHotel((s) => s.locale);
  const p = properties.find((p) => p.id === property)!;
  const arrivals = stays.filter(
    (s) => s.arrival === TODAY && s.status === "reserved",
  );
  const departures = stays.filter(
    (s) => s.departure === TODAY && s.status === "inhouse",
  );
  const inhouse = stays.filter((s) => s.status === "inhouse");
  const ready = rooms.filter(
    (r) =>
      !r.blocked &&
      r.cleaning === "ready" &&
      !inhouse.some((s) => s.room === r.id),
  );
  const needs = rooms.filter((r) => r.blocked || r.cleaning !== "ready");
  const due = stays.reduce((a, s) => a + balance(s), 0);
  return (
    <Screen>
      {process.env.EXPO_OS === "web" && (
        <Title title={t("Good morning.", "Habari za asubuhi.")} />
      )}
      <Pressable
        onPress={() => router.push("/property")}
        accessibilityRole="button"
        style={{ minHeight: 44, gap: 4 }}
      >
        <Label>{t("Tuesday, 29 September", "Jumanne, 29 Septemba")}</Label>
        <Txt size={14} muted>
          {p.name} · {p.location} ⌄
        </Txt>
      </Pressable>
      <Card style={{ backgroundColor: c.soft, padding: 24 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1, gap: 12 }}>
            <Label>{t("Your morning brief", "Muhtasari wa asubuhi")}</Label>
            <Txt size={25} weight="600" style={{ letterSpacing: -0.7 }}>
              {t(
                "A good stay\nstarts with you.",
                "Ukaaji mzuri\nunaanza na wewe.",
              )}
            </Txt>
            <Txt size={13} muted>
              {t(
                `${arrivals.length} ${arrivals.length === 1 ? "arrival" : "arrivals"} to welcome. A little care goes a long way.`,
                `${arrivals.length} ${arrivals.length === 1 ? "mgeni anawasili" : "wageni wanawasili"}. Ukarimu mdogo una thamani kubwa.`,
              )}
            </Txt>
          </View>
          <Doorway size={116} />
        </View>
        <Button
          secondary
          label={t("Prepare for arrivals", "Jiandae kwa wageni")}
          onPress={() => router.push("/stays")}
        />
      </Card>
      <View style={{ flexDirection: "row", gap: 12 }}>
        {[
          [String(arrivals.length), t("Arrivals", "Wanaowasili")],
          [String(departures.length), t("Departures", "Wanaoondoka")],
          [
            `${Math.round((inhouse.length / rooms.length) * 100)}%`,
            t("Occupied", "Vilivyokaliwa"),
          ],
        ].map(([value, label]) => (
          <View key={label} style={{ flex: 1, gap: 4, paddingVertical: 4 }}>
            <Txt size={30} weight="600" style={{ letterSpacing: -1 }}>
              {value}
            </Txt>
            <Txt size={12} muted>
              {label}
            </Txt>
          </View>
        ))}
      </View>
      <View>
        <Section
          title={t("A little attention", "Yanahitaji umakini")}
          action={t("View rooms", "Ona vyumba")}
          onPress={() => router.push("/rooms")}
        />
        {needs.map((r, i) => (
          <Row
            key={r.id}
            icon={r.blocked ? "wrench.and.screwdriver" : "sparkles"}
            web={r.blocked ? "build" : "cleaning_services"}
            title={`${t("Room", "Chumba")} ${r.number}`}
            subtitle={
              r.blocked
                ? t(
                    "AC repair · awaiting inspection",
                    "Matengenezo ya AC · inasubiri ukaguzi",
                  )
                : t(
                    "Prepare before guest arrival",
                    "Andaa kabla ya mgeni kuwasili",
                  )
            }
            onPress={() => router.push(`/room/${r.id}`)}
            after={
              <Badge>
                {r.blocked
                  ? t("Blocked", "Kimezuiwa")
                  : t("To clean", "Kusafisha")}
              </Badge>
            }
            last={i === needs.length - 1}
          />
        ))}
      </View>
      <View>
        <Section
          title={t("Coming through your door", "Wageni wanaokuja")}
          action={t("All stays", "Wageni wote")}
          onPress={() => router.push("/stays")}
        />
        {arrivals.map((s, i) => (
          <Row
            key={s.id}
            title={s.name}
            subtitle={`${t("Room", "Chumba")} ${rooms.find((r) => r.id === s.room)?.number} · ${s.adults} ${t("guests", "wageni")} · ${hotelText(s.source)}`}
            onPress={() => router.push(`/stay/${s.id}`)}
            last={i === arrivals.length - 1}
          />
        ))}
      </View>
      <Card inverted>
        <Txt
          size={11}
          weight="600"
          style={{
            color: c.inverse,
            opacity: 0.8,
            letterSpacing: 1.6,
            textTransform: "uppercase",
          }}
        >
          {t("The bigger picture", "Picha pana")}
        </Txt>
        <Txt size={24} weight="600" style={{ color: c.inverse }}>
          {t("More direct. More yours.", "Moja kwa moja. Zaidi kwako.")}
        </Txt>
        <Txt size={14} style={{ color: c.inverse, opacity: 0.75 }}>
          {t(
            "Bring guests closer with your own booking page, thoughtful offers and better search visibility.",
            "Wakaribishe wageni kupitia ukurasa wako wa nafasi, ofa nzuri na kuonekana zaidi mtandaoni.",
          )}
        </Txt>
        <Pressable
          onPress={() => router.push("/growth")}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Txt weight="600" style={{ color: c.inverse }}>
            {t("Explore growth", "Gundua ukuaji")} →
          </Txt>
        </Pressable>
      </Card>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Txt size={12} muted>
          {ready.length} {t("rooms ready", "vyumba viko tayari")}
        </Txt>
        <Txt size={12} muted>
          TZS {money(due, locale, true)} {t("outstanding", "bado kulipwa")}
        </Txt>
      </View>
      <Demo />
    </Screen>
  );
}
