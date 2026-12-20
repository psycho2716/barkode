import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { useColors } from "@/lib/theme";

export function Screen({ children, refreshing, onRefresh }: { children: ReactNode; refreshing?: boolean; onRefresh?: () => void }) {
  const c = useColors();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: 2 }}>
      <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">{children}</Text>
      {sub ? <Text style={{ color: c.muted, fontSize: 14 }}>{sub}</Text> : null}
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
      style={({ pressed }) => [base, pressed && { opacity: 0.7 }]}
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
    <Text style={[{ color: color ?? (muted ? c.muted : c.text), fontSize: size, fontWeight: bold ? "600" : "400" }, style]}>
      {children}
    </Text>
  );
}

export function Button({ title, onPress, variant = "primary", disabled, busy }: { title: string; onPress: () => void; variant?: "primary" | "secondary" | "danger"; disabled?: boolean; busy?: boolean }) {
  const c = useColors();
  const bg = variant === "primary" ? c.primary : variant === "danger" ? c.danger : "transparent";
  const fg = variant === "secondary" ? c.primary : c.primaryText;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: variant === "secondary" ? c.primary : bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: variant === "danger" ? "#fff" : fg, fontWeight: "600", fontSize: 16 }}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, hint, error, ...props }: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const c = useColors();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: c.text, fontWeight: "500" }}>{label}</Text>
      <TextInput
        placeholderTextColor={c.muted}
        accessibilityLabel={label}
        style={[styles.input, { color: c.text, borderColor: error ? c.danger : c.border, backgroundColor: c.card }]}
        {...props}
      />
      {error ? <Text style={{ color: c.danger, fontSize: 13 }}>{error}</Text> : hint ? <Text style={{ color: c.muted, fontSize: 13 }}>{hint}</Text> : null}
    </View>
  );
}

/** A row of selectable chips (single choice). */
export function Choice<V extends string>({ label, value, options, onChange }: { label?: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={{ color: c.text, fontWeight: "500" }}>{label}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.chip, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.soft : c.card }]}
            >
              <Text style={{ color: on ? c.primary : c.text, fontWeight: on ? "600" : "400" }}>{o.label}</Text>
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
          borderRadius: 6,
          borderWidth: 2,
          borderColor: checked ? c.primary : c.muted,
          backgroundColor: checked ? c.primary : "transparent",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked ? <Text style={{ color: c.primaryText, fontSize: 15, fontWeight: "800", lineHeight: 18 }}>✓</Text> : null}
      </View>
      <Text style={{ color: c.text, fontSize: 16, fontWeight: "600", flexShrink: 1 }}>{label}</Text>
    </View>
  );
}

export function Pill({ text, tone = "muted" }: { text: string; tone?: "muted" | "success" | "warning" | "danger" | "primary" }) {
  const c = useColors();
  const color = tone === "muted" ? c.muted : c[tone];
  return (
    <View style={[styles.pill, { borderColor: color }]}>
      <Text style={{ color, fontSize: 12, fontWeight: "600" }}>{text}</Text>
    </View>
  );
}

const statusTone: Record<string, "muted" | "success" | "warning" | "danger" | "primary"> = {
  reserved: "primary", issued: "success", completed: "muted", cancelled: "danger", expired: "warning",
  boarded: "muted", no_show: "warning", verified: "success", pending: "warning", mismatch: "danger",
  scheduled: "primary", boarding: "success", departed: "muted", arrived: "muted",
};
export function Status({ status }: { status: string }) {
  return <Pill text={status.replace(/_/g, " ")} tone={statusTone[status] ?? "muted"} />;
}

export function Notice({ children, tone = "warning" }: { children: ReactNode; tone?: "warning" | "danger" | "success" }) {
  const c = useColors();
  return (
    <View style={[styles.notice, { borderColor: c[tone] }]} accessibilityRole="alert">
      <Text style={{ color: c[tone] }}>{children}</Text>
    </View>
  );
}

export function Loading() {
  return <ActivityIndicator style={{ marginTop: 32 }} />;
}

export function Empty({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={{ color: c.muted, textAlign: "center", padding: 24 }}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 12, paddingBottom: 48 },
  title: { fontSize: 26, fontWeight: "700" },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 14, gap: 6 },
  button: { minHeight: 48, borderRadius: 10, borderWidth: 1.5, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, minHeight: 48 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, minHeight: 40, justifyContent: "center" },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: "flex-start" },
  notice: { borderWidth: 1, borderRadius: 10, padding: 12 },
});
