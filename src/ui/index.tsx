import React, { ReactNode } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  TextInput,
  TextStyle,
  ViewStyle,
  useColorScheme,
  ActivityIndicator,
  TextInputProps,
} from "react-native";
import { SymbolView, SymbolViewProps } from "expo-symbols";
import { Image } from "expo-image";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  useReducedMotion,
  FadeIn,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { useHotel, useCopy } from "@/lib/store";
import { useSafeAreaInsets } from "react-native-safe-area-context";
export const light = {
  bg: "#F7F6F2",
  card: "#FFFFFF",
  ink: "#24241F",
  muted: "#77766E",
  line: "#E7E5DE",
  soft: "#EFEEE8",
  inverse: "#FFFFFF",
  danger: "#9C3930",
};
export const dark = {
  bg: "#181916",
  card: "#23241F",
  ink: "#F1F0E9",
  muted: "#ACADA2",
  line: "#36372F",
  soft: "#2E2F28",
  inverse: "#20211C",
  danger: "#F0A398",
};
export function usePalette() {
  const theme = useHotel((s) => s.theme);
  const sys = useColorScheme();
  const isDark = theme === "dark" || (theme === "system" && sys === "dark");
  return { ...(isDark ? dark : light), isDark };
}
export function Txt({
  children,
  size = 16,
  weight = "400",
  muted = false,
  style,
  numberOfLines,
  selectable = false,
}: {
  children: ReactNode;
  size?: number;
  weight?: TextStyle["fontWeight"];
  muted?: boolean;
  style?: TextStyle | TextStyle[];
  numberOfLines?: number;
  selectable?: boolean;
}) {
  const c = usePalette();
  return (
    <Text
      selectable={selectable}
      numberOfLines={numberOfLines}
      style={[
        {
          color: muted ? c.muted : c.ink,
          fontSize: size,
          fontWeight: weight,
          lineHeight: size * 1.4,
          fontVariant: ["tabular-nums"],
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Icon({
  name,
  web = "circle",
  size = 22,
  color,
}: {
  name: SymbolViewProps["name"];
  web?: string;
  size?: number;
  color?: string;
}) {
  const c = usePalette();
  return (
    <SymbolView
      name={
        typeof name === "string"
          ? { ios: name, android: web as never, web: web as never }
          : name
      }
      size={size}
      tintColor={color ?? c.ink}
      weight="regular"
    />
  );
}
export function Screen({
  children,
  style,
  scroll = true,
}: {
  children: ReactNode;
  style?: ViewStyle;
  scroll?: boolean;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  return scroll ? (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        {
          padding: 24,
          paddingBottom: Math.max(32, insets.bottom + 24),
          gap: 24,
          width: "100%",
          maxWidth: 760,
          alignSelf: "center",
        },
        style,
      ]}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={{ flex: 1, backgroundColor: c.bg }}>{children}</View>
  );
}
export function Label({ children }: { children: ReactNode }) {
  return (
    <Txt
      size={11}
      weight="600"
      muted
      style={{ letterSpacing: 1.6, textTransform: "uppercase" }}
    >
      {children}
    </Txt>
  );
}
export function Title({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Txt
        size={34}
        weight="700"
        style={{ letterSpacing: -1.3, lineHeight: 39 }}
      >
        {title}
      </Txt>
      {!!subtitle && <Txt muted>{subtitle}</Txt>}
    </View>
  );
}
export function Card({
  children,
  style,
  inverted = false,
}: {
  children: ReactNode;
  style?: ViewStyle;
  inverted?: boolean;
}) {
  const c = usePalette();
  return (
    <View
      style={[
        {
          backgroundColor: inverted ? c.ink : c.card,
          borderRadius: 20,
          borderCurve: "continuous",
          padding: 20,
          gap: 16,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function Divider() {
  const c = usePalette();
  return (
    <View
      style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }}
    />
  );
}
export function Section({
  title,
  action,
  onPress,
}: {
  title: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
      }}
    >
      <Txt size={19} weight="600" style={{ flex: 1 }}>
        {title}
      </Txt>
      {!!action && (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Txt size={13} muted>
            {action} →
          </Txt>
        </Pressable>
      )}
    </View>
  );
}
const APressable = Animated.createAnimatedComponent(Pressable);
export function Button({
  label,
  onPress,
  secondary = false,
  disabled = false,
  loading = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  loading?: boolean;
  icon?: string;
}) {
  const c = usePalette();
  const v = useSharedValue(1);
  const reduce = useReducedMotion();
  const st = useAnimatedStyle(() => ({ transform: [{ scale: v.get() }] }));
  return (
    <APressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPressIn={() => {
        if (!reduce)
          v.set(withSpring(0.975, { duration: 120, dampingRatio: 1 }));
      }}
      onPressOut={() =>
        v.set(withSpring(1, { duration: 140, dampingRatio: 1 }))
      }
      onPress={() => {
        if (process.env.EXPO_OS !== "web") void Haptics.selectionAsync();
        onPress();
      }}
      style={[
        {
          borderRadius: 999,
          minHeight: 52,
          paddingHorizontal: 24,
          paddingVertical: 14,
          backgroundColor: secondary ? c.soft : c.ink,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: 10,
          opacity: disabled ? 0.4 : 1,
        },
        st,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={secondary ? c.ink : c.inverse} />
      ) : (
        <>
          <Txt
            weight="600"
            size={15}
            style={{
              color: secondary ? c.ink : c.inverse,
              textAlign: "center",
            }}
          >
            {label}
          </Txt>
          {!!icon && (
            <Icon
              name={icon as never}
              web="arrow_forward"
              size={18}
              color={secondary ? c.ink : c.inverse}
            />
          )}
        </>
      )}
    </APressable>
  );
}
export function RoundButton({
  name,
  web,
  label,
  onPress,
}: {
  name: string;
  web: string;
  label: string;
  onPress: () => void;
}) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        height: 44,
        width: 44,
        borderRadius: 999,
        backgroundColor: c.soft,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.5 : 1,
      })}
    >
      <Icon name={name as never} web={web} size={20} />
    </Pressable>
  );
}
export function Badge({
  children,
  solid = false,
}: {
  children: ReactNode;
  solid?: boolean;
}) {
  const c = usePalette();
  return (
    <View
      style={{
        alignSelf: "flex-start",
        backgroundColor: solid ? c.ink : c.soft,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
      }}
    >
      <Txt
        size={11}
        weight="500"
        style={{ color: solid ? c.inverse : c.muted }}
      >
        {children}
      </Txt>
    </View>
  );
}
export function Row({
  title,
  subtitle,
  icon,
  web,
  after,
  onPress,
  last = false,
}: {
  title: string;
  subtitle?: string;
  icon?: string;
  web?: string;
  after?: ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        paddingVertical: 18,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: c.line,
        backgroundColor: pressed ? c.soft : undefined,
        minHeight: 60,
      })}
    >
      {!!icon && (
        <View
          style={{
            height: 44,
            width: 44,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 12,
            backgroundColor: c.soft,
          }}
        >
          <Icon name={icon as never} web={web} />
        </View>
      )}
      <View style={{ flex: 1, gap: 4 }}>
        <Txt weight="500">{title}</Txt>
        {!!subtitle && (
          <Txt size={13} muted>
            {subtitle}
          </Txt>
        )}
      </View>
      {after}
      {onPress && (
        <Icon
          name="chevron.right"
          web="chevron_right"
          size={15}
          color={c.muted}
        />
      )}
    </Pressable>
  );
}
export function Field({
  label,
  error,
  ...props
}: TextInputProps & { label: string; error?: string }) {
  const c = usePalette();
  return (
    <View style={{ gap: 8 }}>
      <Txt size={13} weight="600">
        {label}
      </Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        {...props}
        style={[
          {
            borderWidth: 1,
            borderColor: error ? c.danger : c.line,
            borderRadius: 12,
            borderCurve: "continuous",
            backgroundColor: c.card,
            color: c.ink,
            minHeight: 52,
            padding: 16,
            fontSize: 16,
            textAlignVertical: props.multiline ? "top" : "center",
          },
          props.style,
        ]}
      />
      {!!error && (
        <Txt size={12} style={{ color: c.danger }}>
          {error}
        </Txt>
      )}
    </View>
  );
}
export function Notice({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  const c = usePalette();
  return (
    <Animated.View
      entering={FadeIn.duration(150)}
      style={{
        borderRadius: 12,
        borderWidth: 1,
        borderColor: error ? c.danger : c.line,
        padding: 16,
        flexDirection: "row",
        gap: 12,
        alignItems: "flex-start",
      }}
    >
      <Icon
        name={error ? "exclamationmark.circle" : "checkmark.circle"}
        web={error ? "error_outline" : "check_circle"}
        size={18}
        color={error ? c.danger : c.muted}
      />
      <Txt size={13} style={{ flex: 1, color: error ? c.danger : c.muted }}>
        {children}
      </Txt>
    </Animated.View>
  );
}
export function Empty({ title, body }: { title: string; body: string }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 48, gap: 12 }}>
      <Icon name="tray" web="inbox" size={36} />
      <Txt size={20} weight="600">
        {title}
      </Txt>
      <Txt muted style={{ textAlign: "center", maxWidth: 300 }}>
        {body}
      </Txt>
    </View>
  );
}
export function Doorway({ size = 160 }: { size?: number }) {
  const c = usePalette();
  return (
    <Image
      source={require("../../assets/brand/doorway.png")}
      style={{
        width: size,
        height: size,
        opacity: c.isDark ? 0.7 : 0.9,
        backgroundColor: c.isDark ? "#CECCC0" : "transparent",
        borderRadius: 20,
      }}
      contentFit="contain"
    />
  );
}
export function Demo() {
  const t = useCopy();
  return (
    <Txt size={11} muted style={{ textAlign: "center" }}>
      {t(
        "Sample workspace · Changes stay on this device",
        "Eneo la majaribio · Mabadiliko yanabaki kwenye kifaa hiki",
      )}
    </Txt>
  );
}
