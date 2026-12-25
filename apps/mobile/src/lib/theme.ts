/**
 * barKode passenger palette. Each colour comes from the crossing and has one job (DESIGN.md):
 * sea = act, starboard green = room to board, lifebuoy orange = hurry, port-light red = full or closed.
 * Keep key names stable: screens use them directly.
 */
const light = {
  background: "#f4f8fb",
  card: "#ffffff",
  cardAlt: "#edf3f8",
  text: "#142536",
  text2: "#44566a",
  muted: "#5e7085",
  border: "#e2eaf1",
  borderStrong: "#c9d5e0",
  primary: "#0a6cd1",
  primaryText: "#ffffff",
  link: "#0a63c2",
  soft: "#e6f1fd",
  /** Labels on the blue ticket card. */
  onPrimaryMuted: "#eaf3fe",
  navy: "#0a6cd1",
  /** The water layers under each screen's title (textures, never text). */
  lagoon: "#1597b8",
  shallows: "#bfe7ef",
  /** Sunrise amber: the sun in the logo and headers. 3.3:1 on sea blue, never for text. */
  sunrise: "#ffc53d",
  /** Sand: the tear-off stub of a ticket. */
  sand: "#fbf0d9",
  sandEdge: "#e8d4a8",
  signal: "#0b7a54",
  danger: "#b42318",
  dangerSoft: "#fdecea",
  success: "#137a4b",
  successSoft: "#e6f6ee",
  warning: "#9a4a05",
  warningSoft: "#fff0e4",
  /** Lifebuoy orange: a sailing past its load mark. A graphic colour, never text. */
  buoy: "#e2620e",
};

export type Colors = typeof light;
/** The brand is light only (user's choice, 2026-12-22); app.json sets userInterfaceStyle "light". */
export function useColors(): Colors {
  return light;
}

/**
 * Big Shoulders for what you read at a glance (titles, times, ports, prices): tall and narrow, like lettering
 * on a hull. Overpass, drawn from road signs, for everything else. Android needs one family per weight.
 */
export const fonts = {
  regular: "Overpass_400Regular",
  medium: "Overpass_500Medium",
  semibold: "Overpass_600SemiBold",
  bold: "Overpass_700Bold",
  display: "BigShoulders_800ExtraBold",
} as const;

/**
 * Line height for the display face. Big Shoulders needs 1.2 times its size from ascender to descender, and
 * Android cuts off what doesn't fit ("g" in "Sign in").
 */
export const displayLine = (size: number) => Math.ceil(size * 1.25);
