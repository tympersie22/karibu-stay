import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { useHotel, useCopy } from "@/lib/store";
import {
  Screen,
  Title,
  Txt,
  Label,
  Card,
  Section,
  Row,
  Badge,
  Button,
  usePalette,
  Icon,
} from "@/ui";
export default function Growth() {
  const t = useCopy();
  const c = usePalette();
  const property = useHotel((s) => s.property);
  const stays = useHotel((s) => s.stays).filter((s) => s.property === property);
  const campaigns = useHotel((s) => s.campaigns).filter(
    (s) => s.property === property,
  );
  const direct = Math.round(
    (stays.filter((s) => s.source === "Direct").length /
      Math.max(1, stays.length)) *
      100,
  );
  return (
    <Screen>
      {process.env.EXPO_OS === "web" && (
        <Title title={t("Room to grow.", "Nafasi ya kukua.")} />
      )}
      <Txt muted>
        {t(
          "More meaningful stays. A healthier business.",
          "Ukaaji wenye maana. Biashara imara zaidi.",
        )}
      </Txt>
      <Card inverted>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Txt
            size={11}
            weight="500"
            style={{ color: c.inverse, opacity: 0.7, letterSpacing: 1.4 }}
          >
            {t("YOUR DIRECT CHANNEL", "NAFASI ZA MOJA KWA MOJA")}
          </Txt>
          <Icon name="arrow.up.right" web="north_east" color={c.inverse} />
        </View>
        <Txt
          size={46}
          weight="600"
          style={{ letterSpacing: -2, color: c.inverse }}
        >
          {direct}%
        </Txt>
        <Txt size={14} style={{ color: c.inverse, opacity: 0.8 }}>
          {t(
            "of your sample reservations come directly to you. Let’s make that relationship stronger.",
            "ya nafasi za mfano zinakuja moja kwa moja. Tuimarishe uhusiano huo.",
          )}
        </Txt>
        <Pressable
          onPress={() => router.push("/website")}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Txt size={15} weight="600" style={{ color: c.inverse }}>
            {t("View your booking page", "Ona ukurasa wa nafasi")} →
          </Txt>
        </Pressable>
      </Card>
      <View>
        <Section
          title={t(
            "Small steps. Lasting growth.",
            "Hatua ndogo. Ukuaji wa kudumu.",
          )}
        />
        <Row
          icon="magnifyingglass"
          web="search"
          title={t("Be easier to find", "Patikana kwa urahisi")}
          subtitle={t(
            "Search previews, English & Kiswahili SEO",
            "Muonekano wa utafutaji, SEO kwa lugha mbili",
          )}
          onPress={() => router.push("/flows/seo")}
        />
        <Row
          icon="envelope.open"
          web="mail_outline"
          title={t(
            "Give guests a reason to return",
            "Wape wageni sababu ya kurudi",
          )}
          subtitle={t(
            "Thoughtful campaigns for your audience",
            "Kampeni zenye maana kwa wageni wako",
          )}
          onPress={() => router.push("/flows/campaign")}
        />
        <Row
          icon="gift"
          web="redeem"
          title={t(
            "Make each stay a little more",
            "Ongeza thamani ya kila ukaaji",
          )}
          subtitle={t(
            "Transfers, experiences & late check-out",
            "Usafiri, matembezi na kuondoka baadaye",
          )}
          onPress={() => router.push("/flows/upsell")}
          last
        />
      </View>
      <Card style={{ backgroundColor: c.soft }}>
        <Label>{t("A thoughtful idea", "Wazo lenye maana")}</Label>
        <Txt size={23} weight="600" style={{ letterSpacing: -0.5 }}>
          {t("The long-weekend escape.", "Mapumziko ya wikendi ndefu.")}
        </Txt>
        <Txt size={14} muted>
          {t(
            "Bundle two nights with a local experience. Make the value clear, without racing to the lowest price.",
            "Unganisha usiku mbili na matembezi ya eneo. Onyesha thamani bila kushusha bei kupita kiasi.",
          )}
        </Txt>
        <Button
          label={t("Create an offer", "Tengeneza ofa")}
          onPress={() => router.push("/flows/campaign")}
        />
      </Card>
      <View>
        <Section
          title={t("Your campaigns", "Kampeni zako")}
          action={t("Create", "Tengeneza")}
          onPress={() => router.push("/flows/campaign")}
        />
        {campaigns.length ? (
          campaigns.map((cp, i) => (
            <Row
              key={cp.id}
              title={cp.name}
              subtitle={`${cp.audience} · ${cp.channel}`}
              after={<Badge>{t("Draft", "Rasimu")}</Badge>}
              last={i === campaigns.length - 1}
            />
          ))
        ) : (
          <Txt size={14} muted style={{ paddingVertical: 16 }}>
            {t(
              "Your next great invitation starts here. Create your first campaign draft.",
              "Mwaliko wako mzuri unaanzia hapa. Tengeneza rasimu ya kwanza.",
            )}
          </Txt>
        )}
      </View>
      <Row
        title={t("Revenue & channel mix", "Mapato na njia za nafasi")}
        icon="chart.bar"
        web="bar_chart"
        subtitle={t("Understand what is working", "Elewa kinachofanya kazi")}
        onPress={() => router.push("/insights")}
        last
      />
    </Screen>
  );
}
