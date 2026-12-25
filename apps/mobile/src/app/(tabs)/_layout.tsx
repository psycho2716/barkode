import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Tabs } from "expo-router/js-tabs";
import type { ComponentProps } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, useColors } from "@/lib/theme";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];
const tabs: { name: string; title: string; on: IconName; off: IconName }[] = [
  { name: "index", title: "Book", on: "ferry", off: "ferry" },
  { name: "my-trips", title: "My trips", on: "ticket-confirmation", off: "ticket-confirmation-outline" },
  { name: "travelers", title: "Travelers", on: "account-group", off: "account-group-outline" },
  { name: "profile", title: "Profile", on: "account-circle", off: "account-circle-outline" },
];

/** barKode's own tab bar (the system one can't carry the design, and looked unstyled on the web). */
export default function TabsLayout() {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: c.link,
        tabBarInactiveTintColor: c.muted,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12 },
        tabBarStyle: { backgroundColor: c.card, borderTopWidth: 2, borderTopColor: c.shallows, height: 72 + bottom, paddingTop: 6, paddingBottom: 8 + bottom },
      }}
    >
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarAccessibilityLabel: t.title,
            // The open tab sits in a lifebuoy-shaped pill of shallow water.
            tabBarIcon: ({ focused, color }) => (
              <View style={{ width: 56, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: focused ? c.shallows : "transparent" }}>
                <MaterialCommunityIcons name={focused ? t.on : t.off} size={24} color={color as string} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
