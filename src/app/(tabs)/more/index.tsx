import { Switch, View } from "react-native";
import { router } from "expo-router";
import { useHotel, useCopy, useHotelText } from "@/lib/store";
import { properties } from "@/lib/domain";
import {
  Screen,
  Title,
  Txt,
  Card,
  Label,
  Row,
  Badge,
  Demo,
  usePalette,
} from "@/ui";
export default function More() {
  const t = useCopy();
  const hotelText = useHotelText();
  const c = usePalette();
  const locale = useHotel((s) => s.locale);
  const property = useHotel((s) => s.property);
  const plan = useHotel((s) => s.plan);
  const p = properties.find((p) => p.id === property)!;
  return (
    <Screen>
      {process.env.EXPO_OS === "web" && (
        <Title title={t("Your hotel, your way.", "Hoteli yako, namna yako.")} />
      )}
      <Card>
        <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              backgroundColor: c.soft,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Txt size={26} weight="700">
              k.
            </Txt>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Txt size={22} weight="600">
              karibu stay.
            </Txt>
            <Txt size={13} muted>
              {t("A calmer way to host.", "Njia tulivu ya kuwakaribisha.")}
            </Txt>
          </View>
        </View>
        <Row
          title={p.name}
          subtitle={`${p.location} · ${hotelText(p.region)}`}
          onPress={() => router.push("/property")}
          last
        />
      </Card>
      <View>
        <Label>{t("Make yourself at home", "Jisikie nyumbani")}</Label>
        <Row
          title={t("Use Kiswahili", "Tumia Kiswahili")}
          subtitle={t(
            "Your language, across the whole app",
            "Lugha yako, kwenye programu nzima",
          )}
          after={
            <Switch
              accessibilityLabel="Kiswahili"
              value={locale === "sw"}
              onValueChange={(v) =>
                useHotel.getState().setLocale(v ? "sw" : "en")
              }
              trackColor={{ false: c.line, true: c.ink }}
              thumbColor={c.card}
            />
          }
        />
        <Row
          title={t("Dark appearance", "Mwonekano wa giza")}
          subtitle={t(
            "A quieter view for the evening shift",
            "Mwonekano tulivu kwa zamu ya jioni",
          )}
          after={
            <Switch
              accessibilityLabel={t("Dark appearance", "Mwonekano wa giza")}
              value={c.isDark}
              onValueChange={(v) =>
                useHotel.getState().setTheme(v ? "dark" : "light")
              }
              trackColor={{ false: c.line, true: c.ink }}
              thumbColor={c.card}
            />
          }
          last
        />
      </View>
      <View>
        <Label>{t("Your business", "Biashara yako")}</Label>
        <Row
          title={t("Your plan", "Mpango wako")}
          subtitle={t(
            "Simple options as your hotel grows",
            "Chaguo rahisi hoteli yako inapokua",
          )}
          after={<Badge>{plan}</Badge>}
          icon="square.stack"
          web="layers"
          onPress={() => router.push("/plans")}
        />
        <Row
          title={t("Revenue & insights", "Mapato na uchambuzi")}
          icon="chart.bar"
          web="bar_chart"
          onPress={() => router.push("/insights")}
        />
        <Row
          title={t("Shift handover", "Makabidhiano ya zamu")}
          subtitle={t(
            "Leave the next team a clear note",
            "Waachie timu inayofuata ujumbe wazi",
          )}
          icon="note.text"
          web="description"
          onPress={() => router.push("/flows/handover")}
        />
        <Row
          title={t("Direct-booking page", "Ukurasa wa nafasi")}
          icon="globe"
          web="language"
          onPress={() => router.push("/website")}
          last
        />
      </View>
      <Card style={{ backgroundColor: c.soft }}>
        <Label>{t("Built around hospitality", "Imejengwa kwa ukarimu")}</Label>
        <Txt size={14} muted>
          {t(
            "One thoughtful place for your guests, your team and your next chapter. Made for Mainland Tanzania and Zanzibar.",
            "Sehemu moja kwa wageni, timu na hatua yako inayofuata. Kwa Tanzania Bara na Zanzibar.",
          )}
        </Txt>
        <Txt size={12} muted>
          {t(
            "Interactive concept. No payments, messages or website changes are sent outside this device.",
            "Mfano wa majaribio. Malipo, ujumbe na tovuti havitumwi nje ya kifaa hiki.",
          )}
        </Txt>
      </Card>
      <Demo />
    </Screen>
  );
}
