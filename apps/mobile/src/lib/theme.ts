import { useColorScheme } from "react-native";

/**
 * barKode "Harbour" palette, the same tokens as the dashboard (apps/web/src/app/globals.css, DESIGN.md).
 * Keep key names stable: screens use them directly.
 */
const light = {
  background: "#f7f8fa",
  card: "#ffffff",
  cardAlt: "#eff1f5",
  text: "#172033",
  text2: "#39465a",
  muted: "#526179",
  border: "#e0e4eb",
  borderStrong: "#818ea1",
  primary: "#2453d4",
  primaryText: "#ffffff",
  link: "#214abc",
  soft: "#e9efff",
  danger: "#a3201b",
  dangerSoft: "#fbe8e7",
  success: "#17663a",
  successSoft: "#e5f3ea",
  warning: "#8a4b08",
  warningSoft: "#fcf0df",
};
const dark: typeof light = {
  background: "#10141e",
  card: "#181e2b",
  cardAlt: "#232b3a",
  text: "#f0f3fa",
  text2: "#c2cbe0",
  muted: "#a1aec6",
  border: "#303a4d",
  borderStrong: "#637189",
  primary: "#3659ce",
  primaryText: "#ffffff",
  link: "#a9bfff",
  soft: "#263454",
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
