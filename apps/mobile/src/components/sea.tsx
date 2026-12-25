import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { displayLine, fonts, useColors } from "@/lib/theme";

/** One swell of the sea, repeated across a 400-wide strip. */
const swell = (y: number, rise: number, step: number) => {
  let d = `M0 ${y}`;
  for (let x = 0; x < 400; x += step) d += ` q${step / 4} ${-rise} ${step / 2} 0 t${step / 2} 0`;
  return d;
};

/** barKode's texture: three layers of water, the last one in the colour of whatever lies below. */
export function Swell({ below, height = 30 }: { below: string; height?: number }) {
  const c = useColors();
  return (
    <Svg width="100%" height={height} viewBox="0 0 400 30" preserveAspectRatio="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={`${swell(12, 8, 80)} V30 H0 Z`} fill={c.lagoon} />
      <Path d={`${swell(19, 7, 100)} V30 H0 Z`} fill={c.shallows} />
      <Path d={`${swell(26, 5, 50)} V30 H0 Z`} fill={below} />
    </Svg>
  );
}

/** The top of a screen: the sea, a rising sun at the horizon, and the screen's title. */
export function SeaHeader({ title, sub, children, lead }: { title: string; sub?: ReactNode; children?: ReactNode; lead?: ReactNode }) {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: c.primary }}>
      <Svg width={120} height={120} viewBox="0 0 120 120" style={{ position: "absolute", top: top - 40, right: -36 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Circle cx={60} cy={60} r={58} fill="rgba(255,255,255,0.07)" />
        <Circle cx={60} cy={60} r={38} fill="rgba(255,255,255,0.08)" />
        <Circle cx={60} cy={60} r={20} fill={c.sunrise} />
      </Svg>
      <View style={{ paddingTop: top + 12, paddingHorizontal: 16, gap: 2 }}>
        {lead}
        <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 36, lineHeight: displayLine(36), color: c.primaryText, paddingRight: 56 }}>{title}</Text>
        {typeof sub === "string" ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: c.onPrimaryMuted, paddingRight: 40 }}>{sub}</Text> : sub}
        {children}
      </View>
      <Swell below={c.background} />
    </View>
  );
}
