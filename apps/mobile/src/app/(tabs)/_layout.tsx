import { NativeTabs } from "expo-router/unstable-native-tabs";
import { fonts, useColors } from "@/lib/theme";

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
        <NativeTabs.Trigger.Icon sf="ferry" md="directions_boat" />
        <NativeTabs.Trigger.Label>Trips</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="my-trips">
        <NativeTabs.Trigger.Icon sf="qrcode" md="qr_code_2" />
        <NativeTabs.Trigger.Label>My trips</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="travelers">
        <NativeTabs.Trigger.Icon sf="person.2" md="group" />
        <NativeTabs.Trigger.Label>Travelers</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf="person.crop.circle" md="account_circle" />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
