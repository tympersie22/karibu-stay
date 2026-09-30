import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Pressable, View } from "react-native";
import { useCopy, useHotel } from "@/lib/store";
import { dateLabel } from "@/lib/localization";
import { Txt, usePalette } from "@/ui";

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
  const t = useCopy();
  return (
    <View style={{ gap: 8 }}>
      <Txt size={13} weight="600">
        {label}
      </Txt>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${dateLabel(value, locale)}`}
        onPress={() =>
          DateTimePickerAndroid.open({
            value: new Date(`${value}T12:00:00`),
            mode: "date",
            display: "default",
            positiveButton: { label: t("Choose", "Chagua") },
            negativeButton: { label: t("Cancel", "Ghairi") },
            onValueChange: (_, next) =>
              onChange(
                `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`,
              ),
          })
        }
        style={({ pressed }) => ({
          borderRadius: 12,
          borderWidth: 1,
          borderColor: c.line,
          padding: 16,
          minHeight: 52,
          backgroundColor: pressed ? c.soft : c.card,
        })}
      >
        <Txt>{dateLabel(value, locale)}</Txt>
      </Pressable>
    </View>
  );
}
