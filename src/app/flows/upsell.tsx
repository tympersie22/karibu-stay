import { useDraftGuard } from "@/lib/use-draft-guard";
import { useRef, useState } from "react";
import { View, Pressable } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useHotel, useCopy } from "@/lib/store";
import { money } from "@/lib/domain";
import {
  Screen,
  Txt,
  Label,
  Row,
  Button,
  Notice,
  usePalette,
  Icon,
} from "@/ui";
export default function Upsell() {
  const t = useCopy();
  const guard = useDraftGuard();
  const c = usePalette();
  const { id: initial } = useLocalSearchParams<{ id?: string }>();
  const property = useHotel((s) => s.property);
  const locale = useHotel((s) => s.locale);
  const guests = useHotel((s) => s.stays).filter(
    (s) =>
      s.property === property && !["departed", "cancelled"].includes(s.status),
  );
  const [id, setId] = useState(initial ?? "");
  const [offer, setOffer] = useState(0);
  const [saved, setSaved] = useState(false);
  const submitted = useRef(false);
  const offers = [
    {
      title: t("Airport welcome", "Mapokezi uwanja wa ndege"),
      body: t(
        "A smooth arrival, door to door.",
        "Kuwasili kwa urahisi, hadi hotelini.",
      ),
      price: 65000,
      icon: "car",
      web: "directions_car",
    },
    {
      title: t("A taste of the neighbourhood", "Onja maisha ya eneo"),
      body: t(
        "A hosted local walking experience.",
        "Matembezi na mwenyeji wa eneo.",
      ),
      price: 45000,
      icon: "figure.walk",
      web: "directions_walk",
    },
    {
      title: t("A slower goodbye", "Kuondoka kwa utulivu"),
      body: t(
        "Late check-out, subject to availability.",
        "Kuondoka baadaye, nafasi ikiruhusu.",
      ),
      price: 50000,
      icon: "sun.horizon",
      web: "wb_twilight",
    },
  ];
  return (
    <Screen>
      {guard.dialog}
      <Label>
        {t("Hospitality beyond the room", "Ukarimu zaidi ya chumba")}
      </Label>
      <Txt muted>
        {t(
          "Offer useful extras, clearly priced and always optional.",
          "Toa huduma muhimu, bei wazi na kwa hiari.",
        )}
      </Txt>
      {offers.map((o, i) => (
        <Pressable
          key={o.title}
          disabled={saved}
          onPress={() => {
            guard.changed();
            setOffer(i);
          }}
          style={{
            padding: 20,
            borderWidth: 1,
            borderColor: offer === i ? c.ink : c.line,
            backgroundColor: offer === i ? c.soft : c.card,
            borderRadius: 20,
            gap: 12,
          }}
        >
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <Icon name={o.icon as never} web={o.web} />
            <Txt size={18} weight="600" style={{ flex: 1 }}>
              {o.title}
            </Txt>
            {offer === i && <Icon name="checkmark" web="check" size={18} />}
          </View>
          <Txt size={13} muted>
            {o.body}
          </Txt>
          <Txt weight="600">TZS {money(o.price, locale)}</Txt>
        </Pressable>
      ))}
      <View>
        <Label>{t("Add to a guest stay", "Ongeza kwenye ukaaji")}</Label>
        {guests.map((s, i) => (
          <Row
            key={s.id}
            title={s.name}
            onPress={
              saved
                ? undefined
                : () => {
                    guard.changed();
                    setId(s.id);
                  }
            }
            after={
              id === s.id ? <Icon name="checkmark" web="check" /> : undefined
            }
            last={i === guests.length - 1}
          />
        ))}
      </View>
      {saved ? (
        <>
          <Notice>
            {t(
              "Added once to the guest’s sample folio.",
              "Imeongezwa mara moja kwenye akaunti ya mfano.",
            )}
          </Notice>
          <Button
            label={t("View guest folio", "Ona akaunti ya mgeni")}
            onPress={() => router.dismissTo(`/stay/${id}`)}
          />
        </>
      ) : (
        <Button
          disabled={!id}
          label={t("Add to guest folio", "Ongeza kwenye akaunti")}
          onPress={() => {
            if (submitted.current) return;
            submitted.current = true;
            useHotel.getState().addExtra(id, offers[offer].price);
            guard.saved();
            setSaved(true);
          }}
        />
      )}
      <Notice>
        {t(
          "Confirm availability and guest consent before adding an extra. Example prices are editable in a production catalogue.",
          "Thibitisha upatikanaji na ridhaa ya mgeni kabla ya kuongeza huduma. Bei hizi ni za mfano.",
        )}
      </Notice>
    </Screen>
  );
}
