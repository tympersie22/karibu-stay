import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { useHotel, useCopy } from "@/lib/store";
import { Screen, Txt, Doorway, Button, Label, Demo } from "@/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
export default function Welcome() {
  const t = useCopy();
  const insets = useSafeAreaInsets();
  const locale = useHotel((s) => s.locale);
  return (
    <Screen
      style={{
        paddingTop: Math.max(32, insets.top + 16),
        flexGrow: 1,
        justifyContent: "space-between",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Txt size={25} weight="700" style={{ letterSpacing: -1 }}>
          karibu.
        </Txt>
        <Pressable
          onPress={() =>
            useHotel.getState().setLocale(locale === "en" ? "sw" : "en")
          }
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Txt size={13}>{locale === "en" ? "Kiswahili" : "English"}</Txt>
        </Pressable>
      </View>
      <View style={{ alignItems: "center", gap: 24, paddingVertical: 24 }}>
        <Doorway size={220} />
        <Label>
          {t(
            "A warmer welcome. A clearer day.",
            "Ukarimu zaidi. Siku iliyo wazi.",
          )}
        </Label>
        <Txt
          size={42}
          weight="700"
          style={{ textAlign: "center", letterSpacing: -1.8, lineHeight: 46 }}
        >
          {t(
            "A calmer way\nto run your hotel.",
            "Njia tulivu ya\nkuendesha hoteli.",
          )}
        </Txt>
        <Txt muted style={{ textAlign: "center", maxWidth: 340 }}>
          {t(
            "Care for your guests. Make every room count. Grow at your own pace.",
            "Wajali wageni wako. Tumia kila chumba vizuri. Kua kwa mwendo wako.",
          )}
        </Txt>
      </View>
      <View style={{ gap: 16 }}>
        <Button
          label={t("Step inside", "Karibu ndani")}
          icon="arrow.right"
          onPress={() => {
            useHotel.getState().finishWelcome();
            router.replace("/today");
          }}
        />
        <Txt size={12} muted style={{ textAlign: "center" }}>
          {t(
            "Made for Tanzania. Mainland & Zanzibar.",
            "Kwa ajili ya Tanzania. Bara na Zanzibar.",
          )}
        </Txt>
        <Demo />
      </View>
    </Screen>
  );
}
