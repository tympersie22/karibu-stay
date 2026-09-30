import { Stack, router } from "expo-router";
import { useCopy } from "@/lib/store";
import { usePalette, RoundButton } from "@/ui";
export default function Layout() {
  const c = usePalette();
  const t = useCopy();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.ink,
        headerShadowVisible: false,
        headerLargeTitle: true,
        headerLargeTitleStyle: { fontWeight: "700", color: c.ink },
        headerTitleStyle: { color: c.ink },
        contentStyle: { backgroundColor: c.bg },
        headerShown: process.env.EXPO_OS !== "web",
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: t("Your hotel, your way.", "Hoteli yako, namna yako."),
          headerRight: () => (
            <RoundButton
              name="building.2"
              web="domain"
              label={t("Switch property", "Badili hoteli")}
              onPress={() => router.push("/property")}
            />
          ),
        }}
      />
    </Stack>
  );
}
