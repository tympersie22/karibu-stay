import { useDraftGuard } from "@/lib/use-draft-guard";
import { useState } from "react";
import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { useHotel, useCopy } from "@/lib/store";
import { properties } from "@/lib/domain";
import {
  Screen,
  Txt,
  Label,
  Field,
  Card,
  Button,
  Notice,
  Row,
  Icon,
  usePalette,
} from "@/ui";
export default function SEO() {
  const t = useCopy();
  const guard = useDraftGuard();
  const c = usePalette();
  const property = useHotel((s) => s.property);
  const current = useHotel((s) => s.seo[s.property]);
  const [draft, setDraft] = useState(current);
  const [sw, setSw] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const title = sw ? draft.swTitle : draft.title;
  const desc = sw ? draft.swDescription : draft.description;
  const p = properties.find((p) => p.id === property)!;
  return (
    <Screen>
      {guard.dialog}
      <Txt muted>
        {t(
          "Help the right guests find your hotel, in both languages.",
          "Wasaidie wageni sahihi kuipata hoteli yako kwa lugha zote mbili.",
        )}
      </Txt>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {["English", "Kiswahili"].map((l, i) => (
          <Pressable
            key={l}
            onPress={() => setSw(i === 1)}
            style={{
              padding: 14,
              minHeight: 44,
              borderRadius: 999,
              backgroundColor: sw === (i === 1) ? c.ink : c.soft,
            }}
          >
            <Txt style={{ color: sw === (i === 1) ? c.inverse : c.ink }}>
              {l}
            </Txt>
          </Pressable>
        ))}
      </View>
      <Field
        label={t("Page title", "Kichwa cha ukurasa")}
        value={title}
        onChangeText={(v) => {
          guard.changed();
          setSaved(false);
          setDraft({ ...draft, [sw ? "swTitle" : "title"]: v });
        }}
      />
      <Field
        label={t("Page description", "Maelezo ya ukurasa")}
        value={desc}
        multiline
        style={{ minHeight: 130 }}
        onChangeText={(v) => {
          guard.changed();
          setSaved(false);
          setDraft({ ...draft, [sw ? "swDescription" : "description"]: v });
        }}
      />
      <Card>
        <Label>
          {t("Search preview · illustrative", "Muonekano wa utafutaji · mfano")}
        </Label>
        <Txt size={12} muted>
          {p.name} · {sw ? "sw" : "en"}
        </Txt>
        <Txt size={20} weight="600">
          {title || t("Your hotel title", "Kichwa cha hoteli")}
        </Txt>
        <Txt size={14} muted>
          {desc ||
            t(
              "A useful description of your property.",
              "Maelezo yenye manufaa ya hoteli yako.",
            )}
        </Txt>
      </Card>
      <View>
        <Label>{t("Content readiness", "Utayari wa maudhui")}</Label>
        {[
          [
            t("A clear title", "Kichwa kilicho wazi"),
            title.length >= 15 && title.length <= 65,
          ],
          [
            t("A useful description", "Maelezo yenye manufaa"),
            desc.length >= 50 && desc.length <= 170,
          ],
          [
            t("Both languages prepared", "Lugha zote zimeandaliwa"),
            !!(
              draft.title &&
              draft.description &&
              draft.swTitle &&
              draft.swDescription
            ),
          ],
        ].map(([text, done]) => (
          <Row
            key={String(text)}
            title={String(text)}
            after={
              <Icon
                name={done ? "checkmark.circle" : "circle"}
                web={done ? "check_circle" : "radio_button_unchecked"}
              />
            }
            last
          />
        ))}
      </View>
      {!!error && <Notice error>{error}</Notice>}
      {saved && (
        <Notice>
          {t(
            "Saved to your local booking-page preview.",
            "Imehifadhiwa kwenye muonekano wa ukurasa wa mfano.",
          )}
        </Notice>
      )}
      <Button
        label={t("Save page details", "Hifadhi taarifa za ukurasa")}
        onPress={() => {
          if (
            !draft.title.trim() ||
            !draft.description.trim() ||
            !draft.swTitle.trim() ||
            !draft.swDescription.trim()
          ) {
            setError(
              t(
                "Complete the title and description in both languages.",
                "Jaza kichwa na maelezo kwa lugha zote mbili.",
              ),
            );
            return;
          }
          useHotel.getState().saveSeo(draft);
          guard.saved();
          setSaved(true);
          setError("");
        }}
      />
      <Button
        secondary
        label={t("Preview booking page", "Ona ukurasa wa nafasi")}
        onPress={() => router.push("/website")}
      />
      <Txt size={12} muted>
        {t(
          "Checks are editorial guidance, not a Google ranking score. A live site will also need crawlable pages, canonical URLs, hreflang, accurate hotel data and performance checks.",
          "Ukaguzi huu ni mwongozo wa maudhui, si alama za Google. Tovuti halisi pia itahitaji kurasa zinazopatikana na injini za utafutaji, hreflang na taarifa sahihi.",
        )}
      </Txt>
    </Screen>
  );
}
