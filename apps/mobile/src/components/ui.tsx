import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, useColors } from "@/lib/theme";

export function Screen({ children, refreshing, onRefresh, headerless }: { children: ReactNode; refreshing?: boolean; onRefresh?: () => void; headerless?: boolean }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Android native tabs can initially report zero top inset in an edge-to-edge window.
  const extraTop = Platform.OS === "android" ? Math.max(0, (StatusBar.currentHeight ?? 0) - insets.top) : 0;
  const content = (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={styles.screen}
      contentInsetAdjustmentBehavior={headerless ? "never" : "automatic"}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
    >
      {children}
    </ScrollView>
  );
  // Stack headers already consume the top inset. Auth and passenger tabs have no header.
  return headerless ? (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: c.background, paddingTop: extraTop }}>
      {content}
    </SafeAreaView>
  ) : content;
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: 2 }}>
      <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">{children}</Text>
      {sub ? <Text style={{ color: c.muted, fontSize: 14, fontFamily: fonts.regular, lineHeight: 20 }}>{sub}</Text> : null}
    </View>
  );
}

export function Card({
  children,
  style,
  onPress,
  accessibilityRole = "button",
  accessibilityState,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityRole?: "button" | "checkbox";
  accessibilityState?: { checked?: boolean };
  accessibilityLabel?: string;
}) {
  const c = useColors();
  const base = [styles.card, { backgroundColor: c.card, borderColor: c.border }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [base, pressed && { backgroundColor: c.cardAlt }]}
      android_ripple={{ color: c.cardAlt }}
      accessibilityRole={accessibilityRole}
      accessibilityState={accessibilityState}
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </Pressable>
  );
}

export function T({ children, muted, bold, size = 15, color, style }: { children: ReactNode; muted?: boolean; bold?: boolean; size?: number; color?: string; style?: object }) {
  const c = useColors();
  return (
    <Text style={[{ color: color ?? (muted ? c.muted : c.text), fontSize: size, lineHeight: Math.round(size * 1.4), fontFamily: bold ? fonts.semibold : fonts.regular }, style]}>
      {children}
    </Text>
  );
}

export function Button({ title, onPress, variant = "primary", disabled, busy }: { title: string; onPress: () => void; variant?: "primary" | "secondary" | "danger"; disabled?: boolean; busy?: boolean }) {
  const c = useColors();
  const bg = variant === "primary" ? c.primary : variant === "danger" ? c.dangerSoft : c.card;
  const fg = variant === "primary" ? c.primaryText : variant === "danger" ? c.danger : c.text;
  const border = variant === "primary" ? c.primary : variant === "danger" ? c.dangerSoft : c.borderStrong;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || busy, busy }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontFamily: fonts.semibold, fontSize: 16 }}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, hint, error, ...props }: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const c = useColors();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: c.text, fontFamily: fonts.medium, fontSize: 14 }}>{label}</Text>
      <TextInput
        placeholderTextColor={c.muted}
        accessibilityLabel={label}
        style={[styles.input, { color: c.text, borderColor: error ? c.danger : c.borderStrong, backgroundColor: c.card, fontFamily: fonts.regular }]}
        {...props}
      />
      {error ? <Text style={{ color: c.danger, fontSize: 13, fontFamily: fonts.regular }}>{error}</Text> : hint ? <Text style={{ color: c.muted, fontSize: 13, fontFamily: fonts.regular }}>{hint}</Text> : null}
    </View>
  );
}

/** A row of selectable chips (single choice). */
export function Choice<V extends string>({ label, value, options, onChange }: { label?: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={{ color: c.text, fontFamily: fonts.medium, fontSize: 14 }}>{label}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.chip, { borderColor: on ? c.link : c.borderStrong, backgroundColor: on ? c.soft : c.card }]}
            >
              <Text style={{ color: on ? c.link : c.text, fontFamily: on ? fonts.semibold : fonts.regular, fontSize: 15 }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A visual checkbox with its label; the row it sits in handles the press and carries the a11y role. */
export function Checkbox({ checked, label }: { checked: boolean; label: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 }}>
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 5,
          borderWidth: 2,
          borderColor: checked ? c.primary : c.muted,
          backgroundColor: checked ? c.primary : "transparent",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked ? <View style={{ width: 11, height: 6, borderLeftWidth: 2.5, borderBottomWidth: 2.5, borderColor: c.primaryText, transform: [{ rotate: "-45deg" }], marginTop: -3 }} /> : null}
      </View>
      <Text style={{ color: c.text, fontSize: 16, fontFamily: fonts.medium, flexShrink: 1 }}>{label}</Text>
    </View>
  );
}

type PillTone = "muted" | "success" | "warning" | "danger" | "primary";
export function Pill({ text, tone = "muted" }: { text: string; tone?: PillTone }) {
  const c = useColors();
  const look: Record<PillTone, { fg: string; bg: string }> = {
    muted: { fg: c.text2, bg: c.cardAlt },
    success: { fg: c.success, bg: c.successSoft },
    warning: { fg: c.warning, bg: c.warningSoft },
    danger: { fg: c.danger, bg: c.dangerSoft },
    primary: { fg: c.link, bg: c.soft },
  };
  const { fg, bg } = look[tone];
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} />
      <Text style={{ color: fg, fontSize: 12, fontFamily: fonts.medium }}>{text}</Text>
    </View>
  );
}

const statusTone: Record<string, "muted" | "success" | "warning" | "danger" | "primary"> = {
  reserved: "primary", issued: "success", completed: "muted", cancelled: "danger", expired: "warning",
  boarded: "muted", no_show: "warning", verified: "success", pending: "warning", mismatch: "danger",
  scheduled: "primary", boarding: "success", departed: "muted", arrived: "muted",
};
export function Status({ status }: { status: string }) {
  const label = status === "no_show" ? "No-show" : status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, " ");
  return <Pill text={label} tone={statusTone[status] ?? "muted"} />;
}

export function Notice({ children, tone = "warning" }: { children: ReactNode; tone?: "warning" | "danger" | "success" }) {
  const c = useColors();
  return (
    <View style={[styles.notice, { backgroundColor: c[`${tone}Soft`], borderLeftColor: c[tone] }]} accessibilityRole="alert">
      <Text style={{ color: c[tone], fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 }}>{children}</Text>
    </View>
  );
}

export function Loading() {
  return <ActivityIndicator style={{ marginTop: 32 }} />;
}

export function Empty({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={{ color: c.muted, textAlign: "center", padding: 24, fontFamily: fonts.regular, lineHeight: 21 }}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 16, paddingBottom: 48 },
  title: { fontSize: 30, lineHeight: 36, fontFamily: fonts.semibold, letterSpacing: -0.7 },
  card: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 6, overflow: "hidden" },
  button: { minHeight: 48, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, minHeight: 48 },
  chip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8, minHeight: 44, justifyContent: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 4, paddingHorizontal: 7, paddingVertical: 3, alignSelf: "flex-start" },
  notice: { borderLeftWidth: 3, borderRadius: 6, padding: 12 },
});
