import { useId } from "react";
import { Text, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Rect } from "react-native-svg";
import { fonts, useColors } from "@/lib/theme";

/** A ferry's side view: flat stern, long deck, raked bow. */
const HULL = "M3 3 H300 L317 3 C312 14 303 23 288 23 H16 C8 23 3 17 3 11 Z";
/** Where the load mark sits: past it the sailing is nearly full. */
const MARK = 0.8;

/**
 * barKode's signature: how full a sailing is, drawn as a ferry sitting lower in the water. The hull fills
 * from the stern as seats are taken; the load mark (after a ship's Plimsoll line) shows "nearly full".
 */
export function LoadLine({ taken, capacity, note, height = 22 }: { taken: number; capacity: number; note?: string; height?: number }) {
  const c = useColors();
  // Each gauge needs its own clip id: on the web, ids are shared by the whole page.
  const clip = `hull-${useId().replace(/:/g, "")}`;
  const left = Math.max(0, capacity - taken);
  const share = capacity > 0 ? Math.min(1, taken / capacity) : 0;
  const full = left === 0;
  const tight = !full && share >= MARK;
  // Read like a harbour signal: green there is room, orange hurry, red no more.
  const water = full ? c.danger : tight ? c.buoy : c.signal;
  const words = full ? "Full" : `${left} ${left === 1 ? "seat" : "seats"} left`;
  return (
    <View style={{ gap: 6 }}>
      <Svg width="100%" height={height} viewBox="0 0 320 26" preserveAspectRatio="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Defs>
          <ClipPath id={clip}>
            <Path d={HULL} />
          </ClipPath>
        </Defs>
        <Path d={HULL} fill={c.cardAlt} />
        <G clipPath={`url(#${clip})`}>
          <Rect x={0} y={0} width={320 * share} height={26} fill={water} />
        </G>
        <Path d={HULL} fill="none" stroke={c.text} strokeWidth={1.5} />
        <Circle cx={320 * MARK} cy={13} r={5} fill={c.card} stroke={c.text} strokeWidth={1.5} />
        <Line x1={320 * MARK - 9} y1={13} x2={320 * MARK + 9} y2={13} stroke={c.text} strokeWidth={1.5} />
      </Svg>
      <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: c.text2 }}>
        <Text style={{ fontFamily: fonts.bold, color: full ? c.danger : tight ? c.warning : c.text }}>{words}</Text>
        {note ? `. ${note}` : ""}
      </Text>
    </View>
  );
}
