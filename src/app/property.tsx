import { router } from "expo-router";
import { properties } from "@/lib/domain";
import { useHotel, useCopy, useHotelText } from "@/lib/store";
import { Screen, Row, Txt, Icon, Label } from "@/ui";
export default function Property() {
  const t = useCopy();
  const hotelText = useHotelText();
  const active = useHotel((s) => s.property);
  return (
    <Screen>
      <Label>
        {t(
          "One account. A warm welcome everywhere.",
          "Akaunti moja. Ukarimu kila mahali.",
        )}
      </Label>
      {properties.map((p) => (
        <Row
          key={p.id}
          title={p.name}
          subtitle={`${p.location} · ${hotelText(p.region)}`}
          icon="building.2"
          web="domain"
          after={
            active === p.id ? <Icon name="checkmark" web="check" /> : undefined
          }
          onPress={() => {
            useHotel.getState().setProperty(p.id);
            router.back();
          }}
        />
      ))}
      <Txt size={13} muted>
        {t(
          "These are sample hotels. Each keeps its own rooms, reservations and campaigns.",
          "Hizi ni hoteli za mfano. Kila moja ina vyumba, nafasi na kampeni zake.",
        )}
      </Txt>
    </Screen>
  );
}
