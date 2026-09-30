import { useDraftGuard } from "@/lib/use-draft-guard";
import { useRef, useState } from "react";
import { View, Pressable } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useHotel, useCopy } from "@/lib/store";
import { balance, money } from "@/lib/domain";
import {
  Screen,
  Txt,
  Field,
  Label,
  Card,
  Button,
  Notice,
  Empty,
  usePalette,
} from "@/ui";
export default function Payment() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useCopy();
  const guard = useDraftGuard();
  const c = usePalette();
  const locale = useHotel((s) => s.locale);
  const stay = useHotel((s) => s.stays.find((s) => s.id === id));
  const amount = useRef("");
  const [method, setMethod] = useState("Cash");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const submitted = useRef(false);
  if (!stay)
    return (
      <Screen>
        {guard.dialog}
        <Empty
          title={t("Select a guest first", "Chagua mgeni kwanza")}
          body={t(
            "Open a stay to record its payment.",
            "Fungua nafasi ya mgeni kurekodi malipo.",
          )}
        />
      </Screen>
    );
  return (
    <Screen>
      {guard.dialog}
      <Card>
        <Label>{t("Outstanding balance", "Salio la kulipa")}</Label>
        <Txt size={34} weight="600">
          TZS {money(balance(stay), locale)}
        </Txt>
        <Txt muted>{stay.name}</Txt>
      </Card>
      {saved ? (
        <>
          <Notice>
            {t(
              "Payment recorded in the sample folio. No money was moved.",
              "Malipo yamerekodiwa katika mfano. Hakuna fedha zilizohamishwa.",
            )}
          </Notice>
          <Button
            label={t("Back to guest", "Rudi kwa mgeni")}
            onPress={() => router.dismissTo(`/stay/${id}`)}
          />
        </>
      ) : (
        <>
          <Field
            label={t("Amount received · TZS", "Kiasi kilichopokelewa · TZS")}
            placeholder={String(balance(stay))}
            keyboardType="decimal-pad"
            onChangeText={(v) => {
              guard.changed();
              amount.current = v;
            }}
          />
          <View style={{ gap: 12 }}>
            <Label>{t("Payment method", "Njia ya malipo")}</Label>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {["Cash", "Mobile money", "Bank", "Card"].map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setMethod(m)}
                  style={{
                    padding: 14,
                    borderRadius: 12,
                    backgroundColor: method === m ? c.ink : c.soft,
                    minHeight: 44,
                  }}
                >
                  <Txt
                    size={13}
                    style={{ color: method === m ? c.inverse : c.ink }}
                  >
                    {m === "Cash"
                      ? t("Cash", "Taslimu")
                      : m === "Mobile money"
                        ? t("Mobile money", "Pesa kwa simu")
                        : m === "Bank"
                          ? t("Bank", "Benki")
                          : t("Card", "Kadi")}
                  </Txt>
                </Pressable>
              ))}
            </View>
          </View>
          {!!error && <Notice error>{error}</Notice>}
          <Button
            label={t("Record received payment", "Rekodi malipo yaliyopokelewa")}
            onPress={() => {
              if (submitted.current) return;
              const e = useHotel
                .getState()
                .recordPayment(id, Number(amount.current), method);
              if (e)
                setError(
                  t(
                    "Enter an amount above zero and no higher than the balance.",
                    "Weka kiasi zaidi ya sifuri kisichozidi salio.",
                  ),
                );
              else {
                submitted.current = true;
                guard.saved();
                setSaved(true);
              }
            }}
          />
          <Notice>
            {t(
              "Only record money already received. This prototype does not connect to a payment provider.",
              "Rekodi fedha zilizopokelewa tu. Mfano huu haujaunganishwa na mtoa huduma wa malipo.",
            )}
          </Notice>
        </>
      )}
    </Screen>
  );
}
