import { SignIn } from "@clerk/expo/web";
import { Pressable, View } from "react-native";
import { Title, Txt, usePalette } from "@/ui";
import { useCopy, useHotel } from "@/lib/store";

export default function StaffSignIn() {
  const colors = usePalette();
  const t = useCopy();
  const locale = useHotel((s) => s.locale);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center", padding: 24, gap: 20 }}>
      <Title title="Karibu Stay" subtitle={t("Staff sign in", "Ingia kama mfanyakazi")} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["en", "sw"] as const).map((value) => <Pressable key={value} accessibilityRole="button"
          accessibilityState={{ selected: locale === value }} onPress={() => useHotel.getState().setLocale(value)}
          style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: "center", borderRadius: 12,
            backgroundColor: locale === value ? colors.ink : colors.soft }}>
          <Txt style={{ color: locale === value ? colors.inverse : colors.ink }}>{value === "en" ? "English" : "Kiswahili"}</Txt>
        </Pressable>)}
      </View>
      <SignIn />
    </View>
  );
}
