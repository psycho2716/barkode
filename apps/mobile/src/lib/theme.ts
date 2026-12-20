import { useColorScheme } from "react-native";

/**
 * barKode "Harbour" palette, the same tokens as the dashboard (apps/web/src/app/globals.css, DESIGN.md).
 * Keep key names stable: screens use them directly.
 */
const light = {
  background: "#f5f6f8",
  card: "#ffffff",
  cardAlt: "#eef1f4",
  text: "#0e1a26",
  text2: "#3b4855",
  muted: "#5b6875",
  border: "#e1e5ea",
  borderStrong: "#c6cdd5",
  primary: "#0b3b5c",
  primaryText: "#ffffff",
  link: "#0b5a8a",
  soft: "#e4eef6",
  navy: "#0a2f4a",
  signal: "#e2701b",
  danger: "#a3201b",
  dangerSoft: "#fbe8e7",
  success: "#17663a",
  successSoft: "#e5f3ea",
  warning: "#8a4b08",
  warningSoft: "#fcf0df",
};
const dark: typeof light = {
  background: "#0a1118",
  card: "#101921",
  cardAlt: "#17222d",
  text: "#e6ebf0",
  text2: "#b6c1cc",
  muted: "#8a97a4",
  border: "#1f2b37",
  borderStrong: "#2d3b48",
  primary: "#2b74b0",
  primaryText: "#ffffff",
  link: "#7db8e8",
  soft: "#132a3d",
  navy: "#0a2f4a",
  signal: "#f08a3c",
  danger: "#f49b95",
  dangerSoft: "#331514",
  success: "#7fd3a0",
  successSoft: "#102a1c",
  warning: "#f3b66b",
  warningSoft: "#2e200c",
};

export type Colors = typeof light;
export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}

/** IBM Plex Sans, loaded in the root layout. Android needs one family per weight. */
export const fonts = {
  regular: "IBMPlexSans_400Regular",
  medium: "IBMPlexSans_500Medium",
  semibold: "IBMPlexSans_600SemiBold",
} as const;
