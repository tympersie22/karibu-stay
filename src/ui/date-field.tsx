import DateTimePicker from "@react-native-community/datetimepicker";
import { Platform, View } from "react-native";
import { Field, Txt, usePalette } from "@/ui";
import { useHotel } from "@/lib/store";

export function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const c = usePalette();
  const locale = useHotel((s) => s.locale);
  if (Platform.OS === "web")
    return (
      <Field
        label={`${label} · YYYY-MM-DD`}
        value={value}
        onChangeText={onChange}
        autoCapitalize="none"
      />
    );
  const date = new Date(`${value}T12:00:00`);
  return (
    <View style={{ gap: 8 }}>
      <Txt size={13} weight="600">
        {label}
      </Txt>
      <DateTimePicker
        accessibilityLabel={label}
        value={date}
        mode="date"
        display={Platform.OS === "ios" ? "compact" : "default"}
        themeVariant={c.isDark ? "dark" : "light"}
        locale={locale === "sw" ? "sw_TZ" : "en_GB"}
        onValueChange={(_, next) => {
          if (next)
            onChange(
              `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`,
            );
        }}
      />
    </View>
  );
}
