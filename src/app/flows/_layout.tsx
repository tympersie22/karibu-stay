import { Stack, router } from "expo-router";
import { useCopy } from "@/lib/store";
import { RoundButton, usePalette } from "@/ui";
export default function Flows() {
  const c = usePalette();
  const t = useCopy();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.ink,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: c.bg },
        headerLeft: () => (
          <RoundButton
            name="xmark"
            web="close"
            label={t("Close", "Funga")}
            onPress={() => router.back()}
          />
        ),
      }}
    >
      <Stack.Screen
        name="reservation"
        options={{ title: t("New reservation", "Nafasi mpya") }}
      />
      <Stack.Screen
        name="campaign"
        options={{ title: t("A thoughtful invitation", "Mwaliko wenye maana") }}
      />
      <Stack.Screen
        name="seo"
        options={{ title: t("Be easier to find", "Patikana kwa urahisi") }}
      />
      <Stack.Screen
        name="payment"
        options={{ title: t("Record payment", "Rekodi malipo") }}
      />
      <Stack.Screen
        name="upsell"
        options={{ title: t("A little extra", "Huduma ya ziada") }}
      />
      <Stack.Screen
        name="handover"
        options={{ title: t("Shift handover", "Makabidhiano ya zamu") }}
      />
    </Stack>
  );
}
