import { useColorScheme } from "react-native";

const light = {
  background: "#f8fafc",
  card: "#ffffff",
  text: "#0f172a",
  muted: "#64748b",
  border: "#e2e8f0",
  primary: "#155e75",
  primaryText: "#ffffff",
  danger: "#b91c1c",
  success: "#047857",
  warning: "#b45309",
  soft: "#ecfeff",
};
const dark: typeof light = {
  background: "#020617",
  card: "#0f172a",
  text: "#e2e8f0",
  muted: "#94a3b8",
  border: "#1e293b",
  primary: "#22d3ee",
  primaryText: "#042f2e",
  danger: "#f87171",
  success: "#34d399",
  warning: "#fbbf24",
  soft: "#083344",
};

export type Colors = typeof light;
export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}
