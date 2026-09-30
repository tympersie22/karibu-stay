import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { useHotel, useCopy, useHotelText } from "@/lib/store";
import { properties, money } from "@/lib/domain";
import {
  Screen,
  Txt,
  Card,
  Label,
  Button,
  Doorway,
  Row,
  Notice,
  usePalette,
} from "@/ui";
export default function Website() {
  const t = useCopy();
  const hotelText = useHotelText();
  const c = usePalette();
  const property = useHotel((s) => s.property);
  const locale = useHotel((s) => s.locale);
  const seo = useHotel((s) => s.seo[s.property]);
  const rooms = useHotel((s) => s.rooms).filter(
    (r) => r.property === property && !r.blocked,
  );
  const roomTypes = rooms.filter(
    (room, index) => rooms.findIndex((r) => r.type === room.type) === index,
  );
  const p = properties.find((p) => p.id === property)!;
  return (
    <Screen>
      <View style={{ alignItems: "center", gap: 16, paddingVertical: 16 }}>
        <Label>{p.location} · Tanzania</Label>
        <Doorway size={190} />
        <Txt
          size={35}
          weight="600"
          style={{ textAlign: "center", letterSpacing: -1 }}
        >
          {p.name}
        </Txt>
        <Txt size={17} muted style={{ textAlign: "center" }}>
          {locale === "sw" ? seo.swDescription : seo.description}
        </Txt>
        <Pressable
          onPress={() =>
            useHotel.getState().setLocale(locale === "en" ? "sw" : "en")
          }
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Txt size={13}>
            {locale === "en" ? "Soma kwa Kiswahili" : "Read in English"} →
          </Txt>
        </Pressable>
      </View>
      <Card style={{ backgroundColor: c.soft }}>
        <Txt size={24} weight="600">
          {t("Stay a little closer.", "Kaa karibu zaidi.")}
        </Txt>
        <Txt size={14} muted>
          {t(
            "Book with your hosts. Get a personal welcome, thoughtful local tips and a direct line to our team.",
            "Weka nafasi kwa wenyeji wako. Pata mapokezi binafsi, ushauri wa eneo na mawasiliano ya moja kwa moja.",
          )}
        </Txt>
        <Button
          label={t("Find your room", "Tafuta chumba chako")}
          onPress={() => router.push("/flows/reservation")}
        />
      </Card>
      <View>
        <Label>
          {t("A place to feel at home", "Mahali pa kujisikia nyumbani")}
        </Label>
        {roomTypes.map((r, i) => (
          <Row
            key={r.id}
            title={hotelText(r.type)}
            subtitle={`TZS ${money(r.rate, locale)} / ${t("night", "usiku")} · ${t("sample rate", "bei ya mfano")}`}
            onPress={() =>
              router.push({
                pathname: "/flows/reservation",
                params: { room: r.id },
              })
            }
            last={i === roomTypes.length - 1}
          />
        ))}
      </View>
      <Notice>
        {t(
          "Private booking-page preview. Dates and rates are sample data; this page is not published or indexed.",
          "Muonekano wa ukurasa binafsi. Tarehe na bei ni za mfano; ukurasa haujachapishwa.",
        )}
      </Notice>
    </Screen>
  );
}
