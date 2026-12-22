import { NativeTabs } from "expo-router/unstable-native-tabs";
import { fonts, useColors } from "@/lib/theme";

// Android icons are PNGs (`src`): `md` icons need expo-symbols, and without it the whole app crashes here.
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
        <NativeTabs.Trigger.Icon sf="ferry" src={require("../../../assets/tabs/book.png")} />
        <NativeTabs.Trigger.Label>Book</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="my-trips">
        <NativeTabs.Trigger.Icon sf="qrcode" src={require("../../../assets/tabs/trips.png")} />
        <NativeTabs.Trigger.Label>My trips</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="travelers">
        <NativeTabs.Trigger.Icon sf="person.2" src={require("../../../assets/tabs/travelers.png")} />
        <NativeTabs.Trigger.Label>Travelers</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf="person.crop.circle" src={require("../../../assets/tabs/profile.png")} />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
