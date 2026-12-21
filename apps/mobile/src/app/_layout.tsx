import {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  useFonts,
} from "@expo-google-fonts/ibm-plex-sans";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth } from "@/lib/auth";
import { Loading } from "@/components/ui";
import { fonts, useColors } from "@/lib/theme";

function RootStack() {
  const { session, loading } = useAuth();
  const [fontsLoaded, fontError] = useFonts({ IBMPlexSans_400Regular, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold });
  const c = useColors();
  // Fall back to the system font if the bundled fonts fail to load rather than blocking the app.
  if (loading || (!fontsLoaded && !fontError)) return <Loading />;
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.card },
        headerTintColor: c.text,
        headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 17 },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: c.background },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Protected guard={!session} redirectTo="(tabs)">
        <Stack.Screen name="sign-in" options={{ headerShown: false, animation: "none" }} />
        <Stack.Screen name="sign-up" options={{ title: "Create an account" }} />
      </Stack.Protected>
      <Stack.Protected guard={!!session} redirectTo="sign-in">
        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: "none" }} />
        <Stack.Screen name="trip/[id]" options={{ title: "Reserve" }} />
        <Stack.Screen name="reservation/[id]" options={{ title: "Reservation" }} />
        <Stack.Screen name="traveler/[id]" options={{ title: "Traveler" }} />
        <Stack.Screen name="traveler/verify/[id]" options={{ title: "Verify ID" }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="auto" />
      <RootStack />
    </AuthProvider>
  );
}
