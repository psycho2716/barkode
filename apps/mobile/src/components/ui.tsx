import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useState, type ReactNode } from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { displayLine, fonts, useColors } from "@/lib/theme";

/** `noHeader`: for screens without a navigation header, which would otherwise start under the status bar. */
export function Screen({ children, refreshing, onRefresh, noHeader, footer, header }: { children: ReactNode; refreshing?: boolean; onRefresh?: () => void; noHeader?: boolean; footer?: ReactNode; header?: ReactNode }) {
  // A sea header stays put above the scroll and covers the status bar itself.
  const c = useColors();
  const { top, bottom } = useSafeAreaInsets();
  const scroll = (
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
  // Padding outside the scroll view, so scrolled content doesn't slide under the clock either.
  const pad = noHeader && !header ? top : 0;
  if (!footer && !header) return noHeader ? <View style={{ flex: 1, paddingTop: top, backgroundColor: c.background }}>{scroll}</View> : scroll;
  return (
    <View style={{ flex: 1, paddingTop: pad, backgroundColor: c.background }}>
      {header}
      {scroll}
      {footer ? <View style={{ backgroundColor: c.card, borderTopWidth: 1, borderColor: c.borderStrong, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 + bottom, gap: 8 }}>{footer}</View> : null}
    </View>
  );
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
    <Text
      style={[
        { color: color ?? (muted ? c.muted : c.text), fontSize: size, lineHeight: Math.round(size * 1.45), fontFamily: bold ? fonts.semibold : fonts.regular },
        // Headings and totals take the display face, a size up because it is narrow.
        bold && size >= 17 ? { fontFamily: fonts.display, fontSize: Math.round(size * 1.2), lineHeight: displayLine(Math.round(size * 1.2)) } : null,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Button({ title, onPress, variant = "primary", disabled, busy }: { title: string; onPress: () => void; variant?: "primary" | "secondary" | "danger"; disabled?: boolean; busy?: boolean }) {
  const c = useColors();
  // Primary: solid brand blue. Secondary: quiet white with a hairline, so the primary action stands out.
  const bg = variant === "primary" ? c.primary : variant === "danger" ? c.dangerSoft : c.card;
  const fg = variant === "primary" ? c.primaryText : variant === "danger" ? c.danger : c.text2;
  const border = variant === "primary" ? c.primary : variant === "danger" ? c.dangerSoft : c.border;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || busy, busy }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.45 : 1 },
        variant === "primary" && !disabled && styles.primaryLift,
        pressed && { transform: [{ scale: 0.985 }], backgroundColor: variant === "primary" ? c.link : c.cardAlt },
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontFamily: fonts.semibold, fontSize: variant === "primary" ? 16 : 15 }}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, hint, error, ...props }: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const c = useColors();
  const [shown, setShown] = useState(false);
  const secret = !!props.secureTextEntry;
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: c.text, fontFamily: fonts.medium, fontSize: 14 }}>{label}</Text>
      <View>
        <TextInput
          placeholderTextColor={c.muted}
          accessibilityLabel={label}
          style={[styles.input, secret && { paddingRight: 52 }, { color: c.text, borderColor: error ? c.danger : c.borderStrong, backgroundColor: c.card, fontFamily: fonts.regular }]}
          {...props}
          // A password shown as text must not be capitalised or corrected by the keyboard.
          {...(secret && { secureTextEntry: !shown, autoCapitalize: "none", autoCorrect: false })}
        />
        {secret ? (
          <Pressable
            onPress={() => setShown((s) => !s)}
            style={styles.reveal}
            accessibilityRole="button"
            accessibilityLabel={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          >
            <MaterialCommunityIcons name={shown ? "eye-off-outline" : "eye-outline"} size={22} color={c.muted} />
          </Pressable>
        ) : null}
      </View>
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
    <View style={[styles.notice, { backgroundColor: c[`${tone}Soft`] }]} accessibilityRole="alert">
      <MaterialCommunityIcons name={tone === "success" ? "check-circle" : tone === "danger" ? "alert-octagon" : "clock-alert"} size={20} color={c[tone]} />
      <Text style={{ flex: 1, color: c[tone], fontFamily: fonts.medium, fontSize: 15, lineHeight: 21 }}>{children}</Text>
    </View>
  );
}

/** A quiet link with a full-size touch target. */
export function TextLink({ title, onPress, muted }: { title: string; onPress: () => void; muted?: boolean }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={{ minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 }}>
      <Text style={{ color: muted ? c.text2 : c.link, fontFamily: fonts.semibold, fontSize: 16, textDecorationLine: "underline" }}>{title}</Text>
    </Pressable>
  );
}

/** A screen that is still loading: the spinner sits in the middle of it. */
export function Loading() {
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.background }}>
      <ActivityIndicator size="large" color={c.primary} accessibilityLabel="Loading" />
    </View>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ alignItems: "center", gap: 4, paddingVertical: 20 }}>
      <MaterialCommunityIcons name="waves" size={40} color={c.lagoon} />
      <Text style={{ color: c.text2, textAlign: "center", paddingHorizontal: 24, fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 }}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 12, paddingBottom: 48 },
  title: { fontSize: 30, lineHeight: displayLine(30), fontFamily: fonts.display },
  reveal: { position: "absolute", right: 0, top: 0, bottom: 0, width: 48, alignItems: "center", justifyContent: "center" },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8, overflow: "hidden" },
  button: { minHeight: 52, borderRadius: 26, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  // The primary action floats: a soft blue shadow so it reads first on every screen.
  primaryLift: { shadowColor: "#0a6cd1", shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  input: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, minHeight: 52 },
  chip: { borderWidth: 1.5, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 8, minHeight: 44, justifyContent: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4, alignSelf: "flex-start" },
  notice: { flexDirection: "row", gap: 10, borderRadius: 14, padding: 14 },
});
