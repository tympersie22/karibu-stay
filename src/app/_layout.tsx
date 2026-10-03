import { Stack, ThemeProvider, DefaultTheme, DarkTheme } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View, ActivityIndicator, Text, Pressable } from "react-native";
import { useHotel, useCopy } from "@/lib/store";
import { appMode } from "@/lib/runtime";
import { usePalette } from "@/ui";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { LiveStaffRoot } from "@/live/LiveStaffApp";
export const unstable_settings = { initialRouteName: "(tabs)" };

export default function RootLayout() {
  const c = usePalette();
  const t = useCopy();
  const hydrated = useHotel((s) => s.hydrated);
  const onboarded = useHotel((s) => s.onboarded);
  const locale = useHotel((s) => s.locale);
  if (appMode === "production" && process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.EXPO_PUBLIC_API_URL)
    return <GestureHandlerRootView style={{ flex: 1 }}><LiveStaffRoot /></GestureHandlerRootView>;
  if (appMode === "production")
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: c.bg,
          padding: 32,
          justifyContent: "center",
        }}
      >
        <Text style={{ color: c.ink, fontSize: 32, fontWeight: "700", marginBottom: 24 }}>
          Karibu Stay.
        </Text>
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 32 }}>
          {(["en", "sw"] as const).map((choice) => (
            <Pressable
              key={choice}
              accessibilityRole="button"
              accessibilityState={{ selected: locale === choice }}
              onPress={() => useHotel.getState().setLocale(choice)}
              style={{
                minHeight: 44,
                justifyContent: "center",
                paddingHorizontal: 16,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: c.ink,
                backgroundColor: locale === choice ? c.ink : c.bg,
              }}
            >
              <Text style={{ color: locale === choice ? c.bg : c.ink, fontWeight: "600" }}>
                {choice === "en" ? "English" : "Kiswahili"}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={{ color: c.ink, fontSize: 24, fontWeight: "600", marginBottom: 12 }}>
          {t("Service setup in progress", "Maandalizi ya huduma yanaendelea")}
        </Text>
        <Text style={{ color: c.ink, fontSize: 16, lineHeight: 24 }}>
          {t(
            "This build cannot manage real guest stays yet. Contact your hotel administrator for access to the preview.",
            "Toleo hili haliwezi kusimamia ukaaji wa wageni halisi bado. Wasiliana na msimamizi wa hoteli yako ili upate toleo la majaribio.",
          )}
        </Text>
      </View>
    );
  if (!hydrated)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: c.bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={c.ink} />
      </View>
    );
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider
        value={{
          ...(c.isDark ? DarkTheme : DefaultTheme),
          colors: {
            ...(c.isDark ? DarkTheme : DefaultTheme).colors,
            background: c.bg,
            card: c.bg,
            text: c.ink,
            border: c.line,
            primary: c.ink,
          },
        }}
      >
        <StatusBar style={c.isDark ? "light" : "dark"} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: c.bg },
            headerTintColor: c.ink,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: c.bg },
            headerBackButtonDisplayMode: "minimal",
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Protected guard={!onboarded}>
            <Stack.Screen
              name="welcome"
              options={{ headerShown: false, gestureEnabled: false }}
            />
          </Stack.Protected>
          <Stack.Protected guard={onboarded}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="stay/[id]"
              options={{ title: t("Guest stay", "Ukaaji wa mgeni") }}
            />
            <Stack.Screen
              name="room/[id]"
              options={{ title: t("Room details", "Taarifa za chumba") }}
            />
            <Stack.Screen
              name="flows"
              options={{ headerShown: false, presentation: "modal" }}
            />
            <Stack.Screen
              name="property"
              options={{
                title: t("Your properties", "Hoteli zako"),
                presentation: "formSheet",
                sheetAllowedDetents: [0.5, 1],
                sheetGrabberVisible: true,
              }}
            />
            <Stack.Screen
              name="plans"
              options={{
                title: t(
                  "A plan for your next chapter",
                  "Mpango wa hatua yako inayofuata",
                ),
                presentation: "modal",
              }}
            />
            <Stack.Screen
              name="website"
              options={{
                title: t(
                  "Your direct-booking page",
                  "Ukurasa wa nafasi za moja kwa moja",
                ),
              }}
            />
            <Stack.Screen
              name="insights"
              options={{
                title: t("Revenue & insights", "Mapato na uchambuzi"),
              }}
            />
          </Stack.Protected>
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
