import { useDraftGuard } from "@/lib/use-draft-guard";
import { useRef, useState } from "react";
import { useHotel, useCopy } from "@/lib/store";
import { Screen, Txt, Field, Button, Notice, Label } from "@/ui";
export default function Handover() {
  const t = useCopy();
  const guard = useDraftGuard();
  const note = useHotel((s) => s.notes[s.property] ?? "");
  const draft = useRef(note);
  const [saved, setSaved] = useState(false);
  return (
    <Screen>
      {guard.dialog}
      <Label>
        {t(
          "Leave the next shift a little clarity.",
          "Iachie zamu inayofuata uwazi.",
        )}
      </Label>
      <Txt muted>
        {t(
          "What needs attention? What did a guest ask for? What would help the next person?",
          "Nini kinahitaji umakini? Mgeni aliomba nini? Nini kitamsaidia anayefuata?",
        )}
      </Txt>
      <Field
        label={t("Handover note", "Ujumbe wa makabidhiano")}
        defaultValue={note}
        multiline
        style={{ minHeight: 220 }}
        placeholder={t(
          "A clear note goes a long way…",
          "Ujumbe wazi unasaidia…",
        )}
        onChangeText={(v) => {
          guard.changed();
          draft.current = v;
          setSaved(false);
        }}
      />
      {saved && (
        <Notice>
          {t(
            "Handover saved on this device.",
            "Ujumbe umehifadhiwa kwenye kifaa hiki.",
          )}
        </Notice>
      )}
      <Button
        label={t("Save handover", "Hifadhi makabidhiano")}
        onPress={() => {
          useHotel.getState().setNote(draft.current);
          guard.saved();
          setSaved(true);
        }}
      />
    </Screen>
  );
}
