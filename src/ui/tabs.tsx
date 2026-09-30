import { NativeTabs } from "expo-router/unstable-native-tabs";
import { useCopy } from "@/lib/store";
import { usePalette } from "@/ui";
export default function AppTabs() {
  const c = usePalette();
  const t = useCopy();
  return (
    <NativeTabs
      backgroundColor={c.bg}
      tintColor={c.ink}
      labelStyle={{ color: c.muted, selected: { color: c.ink } }}
      disableTransparentOnScrollEdge
    >
      <NativeTabs.Trigger name="today">
        <NativeTabs.Trigger.Label>{t("Today", "Leo")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "sun.max", selected: "sun.max.fill" }}
          md="wb_sunny"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="stays">
        <NativeTabs.Trigger.Label>
          {t("Stays", "Wageni")}
        </NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "calendar", selected: "calendar" }}
          md="calendar_month"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="rooms">
        <NativeTabs.Trigger.Label>
          {t("Rooms", "Vyumba")}
        </NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "bed.double", selected: "bed.double.fill" }}
          md="bed"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="growth">
        <NativeTabs.Trigger.Label>
          {t("Growth", "Ukuaji")}
        </NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="leaf" md="eco" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="more">
        <NativeTabs.Trigger.Label>
          {t("More", "Zaidi")}
        </NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="ellipsis.circle" md="more_horiz" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
