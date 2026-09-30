import { View } from "react-native";
import { useHotel, useCopy, useHotelText } from "@/lib/store";
import { TODAY, money, balance } from "@/lib/domain";
import {
  Screen,
  Txt,
  Card,
  Label,
  Row,
  Notice,
  Section,
  usePalette,
} from "@/ui";
export default function Insights() {
  const t = useCopy();
  const hotelText = useHotelText();
  const c = usePalette();
  const property = useHotel((s) => s.property);
  const locale = useHotel((s) => s.locale);
  const stays = useHotel((s) => s.stays).filter(
    (s) => s.property === property && s.status !== "cancelled",
  );
  const rooms = useHotel((s) => s.rooms).filter((r) => r.property === property);
  const tonight = stays.filter(
    (s) => s.arrival <= TODAY && s.departure > TODAY && s.status !== "departed",
  );
  const revenue = tonight.reduce((a, s) => a + s.rate, 0);
  return (
    <Screen>
      <Label>
        {t(
          "A clearer picture of your business",
          "Picha iliyo wazi ya biashara yako",
        )}
      </Label>
      <Card inverted>
        <Txt size={12} style={{ color: c.inverse, opacity: 0.7 }}>
          {t(
            "Booked room revenue · tonight",
            "Mapato ya vyumba vilivyowekwa · leo usiku",
          )}
        </Txt>
        <Txt
          size={38}
          weight="600"
          style={{ color: c.inverse, letterSpacing: -1 }}
        >
          TZS {money(revenue, locale, true)}
        </Txt>
        <Txt size={13} style={{ color: c.inverse, opacity: 0.7 }}>
          {tonight.length} / {rooms.length}{" "}
          {t("rooms booked", "vyumba vimewekwa nafasi")}
        </Txt>
      </Card>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Card style={{ flex: 1 }}>
          <Label>ADR</Label>
          <Txt size={24} weight="600">
            {money(tonight.length ? revenue / tonight.length : 0, locale, true)}
          </Txt>
          <Txt size={11} muted>
            {t(
              "Average booked room rate · TZS",
              "Wastani wa bei ya chumba · TZS",
            )}
          </Txt>
        </Card>
        <Card style={{ flex: 1 }}>
          <Label>RevPAR</Label>
          <Txt size={24} weight="600">
            {money(revenue / rooms.length, locale, true)}
          </Txt>
          <Txt size={11} muted>
            {t(
              "Booked room revenue / total rooms · TZS",
              "Mapato / vyumba vyote · TZS",
            )}
          </Txt>
        </Card>
      </View>
      <View style={{ gap: 20 }}>
        <Section
          title={t("How guests find you", "Jinsi wageni wanavyokupata")}
        />
        {["Direct", "Booking.com", "Walk-in"].map((source) => {
          const count = stays.filter((s) => s.source === source).length;
          return (
            <View key={source} style={{ gap: 10 }}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                }}
              >
                <Txt size={14}>{hotelText(source)}</Txt>
                <Txt size={14} muted>
                  {count} ·{" "}
                  {Math.round((count / Math.max(1, stays.length)) * 100)}%
                </Txt>
              </View>
              <View
                style={{ height: 8, borderRadius: 8, backgroundColor: c.soft }}
              >
                <View
                  style={{
                    height: 8,
                    borderRadius: 8,
                    backgroundColor: c.ink,
                    width: `${(count / Math.max(1, stays.length)) * 100}%`,
                  }}
                />
              </View>
            </View>
          );
        })}
      </View>
      <View>
        <Row
          title={t("Payments recorded", "Malipo yaliyorekodiwa")}
          after={
            <Txt weight="600">
              TZS{" "}
              {money(
                stays.reduce((a, s) => a + s.paid, 0),
                locale,
                true,
              )}
            </Txt>
          }
        />
        <Row
          title={t("Outstanding guest balances", "Salio la wageni")}
          after={
            <Txt weight="600">
              TZS{" "}
              {money(
                stays.reduce((a, s) => a + balance(s), 0),
                locale,
                true,
              )}
            </Txt>
          }
        />
        <Row
          title={t("Extras added", "Huduma zilizoongezwa")}
          after={
            <Txt weight="600">
              TZS{" "}
              {money(
                stays.reduce((a, s) => a + s.extras, 0),
                locale,
                true,
              )}
            </Txt>
          }
          last
        />
      </View>
      <Notice>
        {t(
          "All figures are calculated from the sample stays. Booked revenue is not collected cash. No year-on-year growth is implied.",
          "Takwimu zinatokana na nafasi za mfano. Mapato ya nafasi si fedha zilizokusanywa.",
        )}
      </Notice>
    </Screen>
  );
}
