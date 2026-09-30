import { useRef, useState } from "react";
import { Alert, Modal, Platform, View } from "react-native";
import { useNavigation } from "expo-router";
import { usePreventRemove } from "expo-router/react-navigation";
import { useCopy } from "./store";
import { Button, Card, Txt, usePalette } from "@/ui";

export function useDraftGuard() {
  const [dirty, setDirty] = useState(false);
  const [discard, setDiscard] = useState<null | (() => void)>(null);
  const committed = useRef(false);
  const navigation = useNavigation();
  const t = useCopy();
  const c = usePalette();
  const title = t(
    "Discard unsaved changes?",
    "Uache mabadiliko bila kuhifadhi?",
  );
  usePreventRemove(dirty, ({ data }) => {
    const leave = () => navigation.dispatch(data.action);
    if (committed.current) {
      leave();
      return;
    }
    if (Platform.OS === "web") setDiscard(() => leave);
    else
      Alert.alert(
        title,
        t(
          "Your changes have not been saved.",
          "Mabadiliko yako hayajahifadhiwa.",
        ),
        [
          { text: t("Keep editing", "Endelea kuhariri"), style: "cancel" },
          { text: t("Discard", "Acha"), style: "destructive", onPress: leave },
        ],
      );
  });
  return {
    changed: () => {
      committed.current = false;
      setDirty(true);
    },
    saved: () => {
      committed.current = true;
      setDirty(false);
    },
    dialog: (
      <Modal
        transparent
        visible={!!discard}
        animationType="fade"
        onRequestClose={() => setDiscard(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#0008",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <Card
            style={{
              width: "100%",
              maxWidth: 420,
              alignSelf: "center",
              backgroundColor: c.card,
            }}
          >
            <Txt size={23} weight="600">
              {title}
            </Txt>
            <Txt muted>
              {t(
                "Your changes have not been saved.",
                "Mabadiliko yako hayajahifadhiwa.",
              )}
            </Txt>
            <Button
              label={t("Keep editing", "Endelea kuhariri")}
              onPress={() => setDiscard(null)}
            />
            <Button
              secondary
              label={t("Discard", "Acha")}
              onPress={() => {
                discard?.();
                setDiscard(null);
              }}
            />
          </Card>
        </View>
      </Modal>
    ),
  };
}
