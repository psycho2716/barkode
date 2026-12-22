import type { ErrorBoundaryProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Pressable, ScrollView, Text, View } from "react-native";
import { supabase } from "@/lib/supabase";

/**
 * Shown instead of a blank screen when a screen throws while rendering. Plain React Native with fixed colours,
 * so it can't fail for the same reason as the screen it replaces (theme, fonts, icons).
 */
export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const button = (label: string, onPress: () => void, primary: boolean) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ minHeight: 52, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: primary ? "#0a6cd1" : "#e6f1fd" }}
    >
      <Text style={{ fontSize: 16, fontWeight: "600", color: primary ? "#ffffff" : "#0a63c2" }}>{label}</Text>
    </Pressable>
  );
  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#f4f8fb" }} contentContainerStyle={{ padding: 20, paddingTop: 72, gap: 16 }}>
      {/* The root layout's StatusBar is gone when this replaces it. */}
      <StatusBar style="dark" />
      <View style={{ gap: 6 }}>
        <Text style={{ fontSize: 22, fontWeight: "700", color: "#142536" }} accessibilityRole="header">Something went wrong</Text>
        <Text style={{ fontSize: 14, color: "#44566a" }}>Take a screenshot of this screen so it can be fixed.</Text>
      </View>
      <Text selectable style={{ fontSize: 14, color: "#b42318" }}>{error.message}</Text>
      <Text selectable style={{ fontSize: 11, color: "#44566a" }}>{error.stack?.split("\n").slice(0, 12).join("\n")}</Text>
      {button("Try again", () => void retry(), true)}
      {button("Sign out", () => void supabase.auth.signOut().then(() => retry()), false)}
    </ScrollView>
  );
}
