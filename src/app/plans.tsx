import { useState } from "react";
import { View, Switch, Pressable } from "react-native";
import { useHotel, useCopy } from "@/lib/store";
import { money } from "@/lib/domain";
import {
  Screen,
  Txt,
  Label,
  Card,
  Button,
  Notice,
  Icon,
  usePalette,
} from "@/ui";
export default function Plans() {
  const t = useCopy();
  const c = usePalette();
  const current = useHotel((s) => s.plan);
  const locale = useHotel((s) => s.locale);
  const [annual, setAnnual] = useState(false);
  const [choice, setChoice] = useState(current);
  const [saved, setSaved] = useState(false);
  const plans = [
    {
      name: "Essential",
      price: 99000,
      subtitle: t("A thoughtful beginning", "Mwanzo wenye maana"),
      items: [
        t("One property · up to 15 rooms", "Hoteli moja · hadi vyumba 15"),
        t("Stays, rooms & guest folios", "Nafasi, vyumba na akaunti"),
        t("English & Kiswahili", "Kiingereza na Kiswahili"),
      ],
    },
    {
      name: "Growth",
      price: 249000,
      subtitle: t(
        "Make more room for possibility",
        "Fungua nafasi ya uwezekano",
      ),
      items: [
        t("One property · up to 50 rooms", "Hoteli moja · hadi vyumba 50"),
        t("Direct booking & SEO tools", "Nafasi za moja kwa moja na SEO"),
        t("Campaigns, upsells & insights", "Kampeni, huduma na uchambuzi"),
      ],
    },
    {
      name: "Collection",
      price: 549000,
      subtitle: t(
        "One view of every welcome",
        "Mwonekano mmoja wa kila hoteli",
      ),
      items: [
        t("Up to 5 properties · 150 rooms", "Hadi hoteli 5 · vyumba 150"),
        t("Group reporting & permissions", "Ripoti na ruhusa za kundi"),
        t("Onboarding & priority support", "Mafunzo na msaada wa haraka"),
      ],
    },
  ];
  return (
    <Screen>
      <Label>
        {t(
          "A business model with room to grow",
          "Mfumo wa biashara wenye nafasi ya kukua",
        )}
      </Label>
      <Txt muted>
        {t(
          "Clear subscriptions. Optional growth services. Your guest relationships stay yours.",
          "Usajili wazi. Huduma za ukuaji kwa hiari. Uhusiano wa wageni unabaki wako.",
        )}
      </Txt>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <View style={{ flex: 1 }}>
          <Txt weight="600">{t("Annual billing", "Malipo ya mwaka")}</Txt>
          <Txt size={12} muted>
            {t(
              "Illustrative 20% annual discount",
              "Punguzo la mfano la 20% kwa mwaka",
            )}
          </Txt>
        </View>
        <Switch
          accessibilityLabel={t("Annual billing", "Malipo ya mwaka")}
          value={annual}
          onValueChange={setAnnual}
          trackColor={{ false: c.line, true: c.ink }}
          thumbColor={c.card}
        />
      </View>
      {plans.map((p) => (
        <Pressable
          key={p.name}
          accessibilityRole="radio"
          accessibilityState={{ checked: p.name === choice }}
          onPress={() => {
            setChoice(p.name);
            setSaved(false);
          }}
        >
          <Card
            style={{
              borderWidth: 1,
              borderColor: p.name === choice ? c.ink : c.line,
            }}
          >
            <View
              style={{ flexDirection: "row", justifyContent: "space-between" }}
            >
              <Txt size={22} weight="600">
                {p.name}
              </Txt>
              {choice === p.name && (
                <Icon name="checkmark.circle.fill" web="check_circle" />
              )}
            </View>
            <Txt size={13} muted>
              {p.subtitle}
            </Txt>
            <View
              style={{
                flexDirection: "row",
                alignItems: "baseline",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <Txt size={29} weight="600">
                TZS {money(p.price * (annual ? 0.8 : 1), locale)}
              </Txt>
              <Txt size={12} muted>
                / {t("month", "mwezi")}
              </Txt>
            </View>
            {annual && (
              <Txt size={12} muted>
                TZS {money(p.price * 0.8 * 12, locale)}{" "}
                {t("billed annually", "hulipwa kwa mwaka")}
              </Txt>
            )}
            {p.items.map((item) => (
              <View key={item} style={{ flexDirection: "row", gap: 12 }}>
                <Icon name="checkmark" web="check" size={15} />
                <Txt size={13} style={{ flex: 1 }}>
                  {item}
                </Txt>
              </View>
            ))}
          </Card>
        </Pressable>
      ))}
      {saved ? (
        <Notice>
          {t(
            `${choice} selected for this demo. No subscription was purchased.`,
            `${choice} umechaguliwa kwa mfano huu. Hakuna usajili ulionunuliwa.`,
          )}
        </Notice>
      ) : (
        <Button
          label={t(`Preview ${choice} plan`, `Jaribu mpango wa ${choice}`)}
          onPress={() => {
            useHotel.getState().setPlan(choice);
            setSaved(true);
          }}
        />
      )}
      <Txt size={12} muted>
        {t(
          "Pricing hypotheses for validation, not a commercial offer. Payment processing, SMS usage and optional setup services would be quoted separately.",
          "Bei za majaribio, si ofa ya biashara. Malipo, SMS na huduma za kuanzisha zitatolewa bei kando.",
        )}
      </Txt>
    </Screen>
  );
}
