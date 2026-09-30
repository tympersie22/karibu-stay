import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
} from "expo-router/ui";
import { Pressable } from "react-native";
import { Icon, Txt, usePalette } from "@/ui";
import { useCopy } from "@/lib/store";
function TabItem({
  children,
  isFocused,
  icon,
  ...props
}: TabTriggerSlotProps & { icon: string }) {
  const c = usePalette();
  return (
    <Pressable
      {...props}
      style={({ pressed }) => ({
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        minHeight: 64,
        borderRadius: 12,
        backgroundColor: isFocused ? c.soft : undefined,
        opacity: pressed ? 0.5 : 1,
      })}
    >
      <Icon
        name="circle"
        web={icon}
        size={22}
        color={isFocused ? c.ink : c.muted}
      />
      <Txt size={11} weight={isFocused ? "600" : "400"}>
        {children}
      </Txt>
    </Pressable>
  );
}
export default function AppTabs() {
  const c = usePalette();
  const t = useCopy();
  return (
    <Tabs style={{ flex: 1, backgroundColor: c.bg }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList
        style={{
          padding: 8,
          paddingBottom: 12,
          backgroundColor: c.bg,
          borderTopColor: c.line,
          borderTopWidth: 1,
          width: "100%",
          maxWidth: 760,
          alignSelf: "center",
          flexDirection: "row",
          gap: 4,
        }}
      >
        <TabTrigger name="today" href="/today" asChild>
          <TabItem icon="wb_sunny">{t("Today", "Leo")}</TabItem>
        </TabTrigger>
        <TabTrigger name="stays" href="/stays" asChild>
          <TabItem icon="calendar_month">{t("Stays", "Wageni")}</TabItem>
        </TabTrigger>
        <TabTrigger name="rooms" href="/rooms" asChild>
          <TabItem icon="bed">{t("Rooms", "Vyumba")}</TabItem>
        </TabTrigger>
        <TabTrigger name="growth" href="/growth" asChild>
          <TabItem icon="eco">{t("Growth", "Ukuaji")}</TabItem>
        </TabTrigger>
        <TabTrigger name="more" href="/more" asChild>
          <TabItem icon="more_horiz">{t("More", "Zaidi")}</TabItem>
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}
