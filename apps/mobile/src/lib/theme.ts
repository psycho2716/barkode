/**
 * barKode "Sea glass" palette, the same tokens as the dashboard (apps/web/src/app/globals.css, DESIGN.md).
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
  onPrimaryMuted: "#d6e8fc",
  navy: "#0a6cd1",
  signal: "#0e8a5f",
  danger: "#b42318",
  dangerSoft: "#fdecea",
  success: "#137a4b",
  successSoft: "#e6f6ee",
  warning: "#8a5300",
  warningSoft: "#fdf3e1",
};

export type Colors = typeof light;
/** The brand is light only (user's choice, 2026-12-22); app.json sets userInterfaceStyle "light". */
export function useColors(): Colors {
  return light;
}

/** IBM Plex Sans, loaded in the root layout. Android needs one family per weight. */
export const fonts = {
  regular: "IBMPlexSans_400Regular",
  medium: "IBMPlexSans_500Medium",
  semibold: "IBMPlexSans_600SemiBold",
} as const;
