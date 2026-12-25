import {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
  useFonts,
} from "@expo-google-fonts/ibm-plex-sans";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth } from "@/lib/auth";
import { Loading } from "@/components/ui";
import { ErrorScreen } from "@/components/error-screen";
import { fonts, useColors } from "@/lib/theme";

/** Expo Router renders this instead of a route that throws while rendering. */
export const ErrorBoundary = ErrorScreen;

function RootStack() {
  const { session, loading } = useAuth();
  const [fontsLoaded, fontError] = useFonts({ IBMPlexSans_400Regular, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold, IBMPlexSans_700Bold });
  const c = useColors();
  // Fall back to the system font if the bundled fonts fail to load rather than blocking the app.
  if (loading || (!fontsLoaded && !fontError)) return <Loading />;
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.primary },
        headerTintColor: c.primaryText,
        headerTitleStyle: { fontFamily: fonts.bold, fontSize: 18 },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: c.background },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="sign-up" options={{ title: "Create an account" }} />
      </Stack.Protected>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="location" options={{ title: "Your location", presentation: "modal" }} />
        <Stack.Screen name="trip/[id]" options={{ title: "Reserve" }} />
        <Stack.Screen name="reservation/[id]" options={{ title: "Reservation" }} />
        <Stack.Screen name="traveler/[id]" options={{ title: "Traveler" }} />
        <Stack.Screen name="traveler/verify/[id]" options={{ title: "ID photo" }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      {/* Every screen starts with sea blue. */}
      <StatusBar style="light" />
      <RootStack />
    </AuthProvider>
  );
}
