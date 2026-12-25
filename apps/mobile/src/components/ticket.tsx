import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { formatManila } from "@barkode/shared";
import { displayLine, fonts, useColors } from "@/lib/theme";
import { Swell } from "@/components/sea";

// ------------------------------------------------------------------ icons (Lucide paths, 24 grid, stroke)
const paths = {
  ship: ["M12 10.189V14", "M12 2v3", "M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6", "M19.38 20A11.6 11.6 0 0 0 21 14l-8.188-3.639a2 2 0 0 0-1.624 0L3 14a11.6 11.6 0 0 0 2.81 7.76", "M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"],
  swap: ["m21 16-4 4-4-4", "M17 20V4", "m3 8 4-4 4 4", "M7 4v16"],
  calendar: ["M8 2v4", "M16 2v4", "M3 10h18"],
  chevron: ["m9 18 6-6-6-6"],
  down: ["m6 9 6 6 6-6"],
  clock: ["M12 6v6l4 2"],
  pin: ["M20 10c0 4.99-5.54 10.19-7.4 11.8a1 1 0 0 1-1.2 0C9.54 20.19 4 14.99 4 10a8 8 0 0 1 16 0", "M12 13a3 3 0 1 0 0-6a3 3 0 0 0 0 6"],
  users: ["M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M22 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"],
} as const;
export type IconName = keyof typeof paths;

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {name === "calendar" ? <Rect x={3} y={4} width={18} height={18} rx={2} /> : null}
      {name === "clock" ? <Circle cx={12} cy={12} r={10} /> : null}
      {name === "users" ? <Circle cx={9} cy={7} r={4} /> : null}
      {paths[name].map((d) => <Path key={d} d={d} />)}
    </Svg>
  );
}

// ------------------------------------------------------------------ helpers
/** "Batangas Port" -> "Batangas": the big label on tickets. */
export const shortPort = (name?: string | null) => (name ?? "").replace(/\s+(Port|Pier|Wharf)$/i, "");

export function formatDuration(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d) return `${d}d ${h}h`;
  return h ? `${h}h ${m % 60}m` : `${m % 60}m`;
}

// ------------------------------------------------------------------ segmented control
export function Segmented<V extends string>({ value, options, onChange }: { value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  const c = useColors();
  return (
    <View style={[s.segment, { backgroundColor: c.cardAlt }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[s.segmentItem, on && { backgroundColor: c.card, shadowColor: "#0a2540", shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 }]}
          >
            <Text style={{ fontFamily: on ? fonts.semibold : fonts.medium, fontSize: 14, color: on ? c.text : c.muted }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ------------------------------------------------------------------ ticket card
export interface TicketDetail { label: string; value: ReactNode }

/**
 * The trip as a ticket: ports and times on top, the route line with the sailing time, then details.
 * tone "primary" is the blue ticket used for the next trip and the boarding pass; "plain" is a white list card.
 */
export function TicketCard({
  from,
  to,
  departsAt,
  durationMin,
  details = [],
  tone = "plain",
  topRight,
  onPress,
  accessibilityLabel,
}: {
  from?: string | null;
  to?: string | null;
  departsAt: string;
  durationMin?: number | null;
  details?: TicketDetail[];
  tone?: "primary" | "plain";
  topRight?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  const primary = tone === "primary";
  const fg = primary ? c.primaryText : c.text;
  const sub = primary ? c.onPrimaryMuted : c.muted;
  const line = primary ? "rgba(255,255,255,0.35)" : c.borderStrong;
  const arrives = durationMin ? new Date(new Date(departsAt).getTime() + durationMin * 60_000).toISOString() : null;

  const body = (
    <>
      {topRight ? <View style={{ alignSelf: "flex-end", marginBottom: -4 }}>{topRight}</View> : null}
      <View style={s.ports}>
        <View style={{ flex: 1 }}>
          <Text style={[s.portLabel, { color: sub }]} numberOfLines={1}>{from}</Text>
          <View style={s.portRow}>
            <Text style={[s.port, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit>{shortPort(from)}</Text>
          </View>
          <Text style={[s.time, { color: fg }]}>{formatManila(departsAt, "time")}</Text>
        </View>
        <View style={{ paddingHorizontal: 8, paddingTop: 18 }}>
          <Icon name="ship" size={22} color={fg} />
        </View>
        <View style={{ flex: 1, alignItems: "flex-end" }}>
          <Text style={[s.portLabel, { color: sub, textAlign: "right" }]} numberOfLines={1}>{to}</Text>
          <Text style={[s.port, { color: fg, textAlign: "right" }]} numberOfLines={1} adjustsFontSizeToFit>{shortPort(to)}</Text>
          <Text style={[s.time, { color: fg }]}>{arrives ? formatManila(arrives, "time") : "—"}</Text>
        </View>
      </View>

      <View style={s.route} accessibilityLabel={durationMin ? `Sailing time ${formatDuration(durationMin * 60_000)}` : undefined}>
        <View style={[s.dot, { backgroundColor: primary ? "#ffffff" : c.primary }]} />
        <View style={[s.dash, { borderColor: line }]} />
        {durationMin ? (
          <View style={[s.duration, { backgroundColor: primary ? "rgba(255,255,255,0.16)" : c.cardAlt }]}>
            <Icon name="clock" size={13} color={fg} />
            <Text style={{ color: fg, fontFamily: fonts.medium, fontSize: 12 }}>{formatDuration(durationMin * 60_000)}</Text>
          </View>
        ) : null}
        <View style={[s.dash, { borderColor: line }]} />
        <View style={[s.dot, { borderWidth: 2, borderColor: primary ? "#ffffff" : c.primary }]} />
      </View>

      {details.length ? (
        <View style={[s.details, { borderTopColor: line }]}>
          {details.map((d) => (
            <View key={d.label} style={{ flexShrink: 1, minWidth: 64 }}>
              <Text style={{ color: sub, fontFamily: fonts.regular, fontSize: 12 }}>{d.label}</Text>
              {typeof d.value === "string" || typeof d.value === "number" ? (
                <Text style={{ color: fg, fontFamily: fonts.semibold, fontSize: 14, marginTop: 2 }} numberOfLines={1}>{d.value}</Text>
              ) : (
                <View style={{ marginTop: 2 }}>{d.value}</View>
              )}
            </View>
          ))}
        </View>
      ) : null}
    </>
  );

  const box = [s.card, primary ? { backgroundColor: c.primary, borderColor: c.primary } : { backgroundColor: c.card, borderColor: c.border }];
  // The blue ticket floats on the same water as the screen tops.
  const sea = primary ? (
    <View style={{ marginHorizontal: -16, marginBottom: -16, marginTop: -4 }}>
      <Swell below={c.sand} height={22} />
    </View>
  ) : null;
  if (!onPress) return <View style={box}>{body}{sea}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      android_ripple={{ color: primary ? "rgba(255,255,255,0.15)" : c.cardAlt }}
      style={({ pressed }) => [...box, pressed && { opacity: 0.92 }]}
    >
      {body}
      {sea}
    </Pressable>
  );
}

/** A perforated tear line between the ticket and the stub (QR code). */
export function Perforation() {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: -14 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[s.notch, { backgroundColor: c.background, marginLeft: -10 }]} />
      <View style={{ flex: 1, borderTopWidth: 1.5, borderStyle: "dashed", borderColor: c.borderStrong }} />
      <View style={[s.notch, { backgroundColor: c.background, marginRight: -10 }]} />
    </View>
  );
}

/** A tappable list row with a chevron, as in the boarding pass sections. */
export function ListRow({ title, value, onPress }: { title: string; value?: ReactNode; onPress?: () => void }) {
  const c = useColors();
  const inner = (
    <>
      <Text style={{ flex: 1, color: c.text, fontFamily: fonts.medium, fontSize: 15 }}>{title}</Text>
      {value ? <Text style={{ color: c.muted, fontFamily: fonts.regular, fontSize: 14 }}>{value}</Text> : null}
      {onPress ? <Icon name="chevron" size={18} color={c.muted} /> : null}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.listRow, { borderColor: c.border }, pressed && { backgroundColor: c.cardAlt }]}>{inner}</Pressable>
  ) : (
    <View style={[s.listRow, { borderColor: c.border }]}>{inner}</View>
  );
}

const s = StyleSheet.create({
  segment: { flexDirection: "row", borderRadius: 26, padding: 4, gap: 4 },
  segmentItem: { flex: 1, minHeight: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 10, overflow: "hidden" },
  ports: { flexDirection: "row", alignItems: "flex-start" },
  portRow: { flexDirection: "row", alignItems: "baseline" },
  portLabel: { fontFamily: fonts.regular, fontSize: 12 },
  port: { fontFamily: fonts.display, fontSize: 32, lineHeight: displayLine(32) },
  time: { fontFamily: fonts.medium, fontSize: 14, marginTop: 1 },
  route: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  dash: { flex: 1, borderTopWidth: 1.5, borderStyle: "dashed" },
  duration: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  details: { flexDirection: "row", justifyContent: "space-between", gap: 12, borderTopWidth: 1, paddingTop: 10 },
  notch: { width: 20, height: 20, borderRadius: 10 },
  listRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 14, borderBottomWidth: 1 },
});
