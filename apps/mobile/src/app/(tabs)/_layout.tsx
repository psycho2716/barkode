import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { fonts, useColors } from "@/lib/theme";

// Android icons come from @expo/vector-icons. Do not use `md`: it needs expo-symbols and crashes without it.
export default function TabsLayout() {
  const c = useColors();
  return (
    <NativeTabs
      backgroundColor={c.card}
      tintColor={c.primary}
      indicatorColor={c.soft}
      iconColor={{ default: c.muted, selected: c.link }}
      labelStyle={{ default: { color: c.muted, fontFamily: fonts.medium }, selected: { color: c.link, fontFamily: fonts.medium } }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf="ferry" src={<NativeTabs.Trigger.VectorIcon family={MaterialCommunityIcons} name="ferry" />} />
        <NativeTabs.Trigger.Label>Book</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="my-trips">
        <NativeTabs.Trigger.Icon sf="qrcode" src={<NativeTabs.Trigger.VectorIcon family={MaterialCommunityIcons} name="ticket-confirmation-outline" />} />
        <NativeTabs.Trigger.Label>My trips</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="travelers">
        <NativeTabs.Trigger.Icon sf="person.2" src={<NativeTabs.Trigger.VectorIcon family={MaterialCommunityIcons} name="account-group-outline" />} />
        <NativeTabs.Trigger.Label>Travelers</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf="person.crop.circle" src={<NativeTabs.Trigger.VectorIcon family={MaterialCommunityIcons} name="account-circle-outline" />} />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
