import { useState } from "react";
import { Pressable, View } from "react-native";
import { useHostedAuth } from "@clerk/expo/hosted-auth";
import { Button, Notice, Screen, Title, Txt, usePalette } from "@/ui";
import { useCopy, useHotel } from "@/lib/store";

export default function StaffSignIn() {
  const t = useCopy();
  const c = usePalette();
  const locale = useHotel((s) => s.locale);
  const { startHostedAuth } = useHostedAuth();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Screen style={{ justifyContent: "center" }}>
      <Title title="Karibu Stay" subtitle={t("Sign in with your hotel staff account.", "Ingia kwa akaunti yako ya wafanyakazi wa hoteli.")} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["en", "sw"] as const).map((value) => <Pressable key={value} accessibilityRole="button"
          accessibilityState={{ selected: locale === value }} onPress={() => useHotel.getState().setLocale(value)}
          style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: "center", borderRadius: 12,
            backgroundColor: locale === value ? c.ink : c.soft }}>
          <Txt style={{ color: locale === value ? c.inverse : c.ink }}>{value === "en" ? "English" : "Kiswahili"}</Txt>
        </Pressable>)}
      </View>
      {!!error && <Notice error>{error}</Notice>}
      <Button
        label={t("Staff sign in", "Ingia kama mfanyakazi")}
        loading={busy}
        onPress={() => {
          setBusy(true);
          void startHostedAuth({ mode: "sign-in" })
            .catch(() => setError(t("Sign-in could not finish. Try again.", "Kuingia hakukukamilika. Jaribu tena.")))
            .finally(() => setBusy(false));
        }}
      />
    </Screen>
  );
}
