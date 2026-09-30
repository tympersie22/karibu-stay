import { useDraftGuard } from "@/lib/use-draft-guard";
import { useRef, useState } from "react";
import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { useHotel, useCopy } from "@/lib/store";
import {
  Screen,
  Txt,
  Label,
  Field,
  Button,
  Card,
  Notice,
  usePalette,
} from "@/ui";
export default function Campaign() {
  const t = useCopy();
  const guard = useDraftGuard();
  const c = usePalette();
  const property = useHotel((s) => s.property);
  const [audience, setAudience] = useState(0);
  const [channel, setChannel] = useState("Email");
  const [saved, setSaved] = useState(false);
  const submitted = useRef(false);
  const [error, setError] = useState("");
  const [initial] = useState(() => ({
    name: t("The long-weekend escape", "Mapumziko ya wikendi ndefu"),
    subject: t(
      "A little time away, just for you",
      "Muda wa mapumziko kwa ajili yako",
    ),
    body: t(
      "Make room for a slower weekend. Stay two nights, enjoy a locally hosted experience, and discover a warmer welcome. Ask us about available dates.",
      "Pata wikendi tulivu. Kaa usiku mbili, furahia matembezi na mwenyeji na ukarimu wetu. Tuulize tarehe zinazopatikana.",
    ),
  }));
  const draft = useRef(initial);
  const audiences = [
    t("Returning guests", "Wageni wanaorudi"),
    t("Local weekend travellers", "Wasafiri wa wikendi"),
    t("Direct-booking enquiries", "Wanaoulizia nafasi"),
  ];
  return (
    <Screen>
      {guard.dialog}
      <Label>
        {t("An invitation, not an interruption.", "Mwaliko wenye maana.")}
      </Label>
      {saved ? (
        <>
          <Card>
            <Txt size={25} weight="600">
              {t("Your invitation is ready.", "Mwaliko wako uko tayari.")}
            </Txt>
            <Txt muted>
              {t(
                "Saved as a draft. Nothing has been sent. Connect a consented audience and messaging provider before delivery.",
                "Imehifadhiwa kama rasimu. Hakuna kilichotumwa. Unganisha hadhira yenye ridhaa na mtoa huduma kabla ya kutuma.",
              )}
            </Txt>
          </Card>
          <Button
            label={t("Back to Growth", "Rudi kwenye Ukuaji")}
            onPress={() => router.dismissTo("/growth")}
          />
        </>
      ) : (
        <>
          <Field
            label={t("Campaign name", "Jina la kampeni")}
            defaultValue={initial.name}
            onChangeText={(v) => {
              guard.changed();
              draft.current.name = v;
            }}
          />
          <View style={{ gap: 12 }}>
            <Label>{t("Who is it for?", "Ni kwa ajili ya nani?")}</Label>
            {audiences.map((a, i) => (
              <Pressable
                key={a}
                onPress={() => setAudience(i)}
                style={{
                  padding: 16,
                  minHeight: 48,
                  borderRadius: 12,
                  backgroundColor: audience === i ? c.ink : c.soft,
                }}
              >
                <Txt style={{ color: audience === i ? c.inverse : c.ink }}>
                  {a}
                </Txt>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {["Email", "WhatsApp"].map((ch) => (
              <Pressable
                key={ch}
                onPress={() => setChannel(ch)}
                style={{
                  padding: 14,
                  minHeight: 44,
                  borderRadius: 12,
                  backgroundColor: ch === channel ? c.ink : c.soft,
                }}
              >
                <Txt style={{ color: ch === channel ? c.inverse : c.ink }}>
                  {ch}
                </Txt>
              </Pressable>
            ))}
          </View>
          <Field
            label={t("Subject / opening line", "Kichwa / mwanzo wa ujumbe")}
            defaultValue={initial.subject}
            onChangeText={(v) => {
              guard.changed();
              draft.current.subject = v;
            }}
          />
          <Field
            label={t("Your invitation", "Mwaliko wako")}
            defaultValue={initial.body}
            multiline
            style={{ minHeight: 176 }}
            onChangeText={(v) => {
              guard.changed();
              draft.current.body = v;
            }}
          />
          {!!error && <Notice error>{error}</Notice>}
          <Button
            label={t("Save campaign draft", "Hifadhi rasimu ya kampeni")}
            onPress={() => {
              if (submitted.current) return;
              if (
                Object.values(draft.current).some((v) => v.trim().length < 3)
              ) {
                setError(
                  t(
                    "Add a name, subject and message before saving.",
                    "Ongeza jina, kichwa na ujumbe kabla ya kuhifadhi.",
                  ),
                );
                return;
              }
              submitted.current = true;
              useHotel.getState().saveCampaign({
                ...draft.current,
                property,
                audience: audiences[audience],
                channel,
                status: "draft",
              });
              guard.saved();
              setSaved(true);
            }}
          />
          <Notice>
            {t(
              "Send only to guests who agreed to marketing. Include an easy way to opt out.",
              "Tuma kwa wageni walioridhia matangazo. Wape njia rahisi ya kujiondoa.",
            )}
          </Notice>
        </>
      )}
    </Screen>
  );
}
