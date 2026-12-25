import { router } from "expo-router";
import { useState } from "react";
import { PROVINCES, type Province } from "@barkode/shared/places";
import { Button, Card, Field, Notice, Screen, T } from "@/components/ui";
import { choosePlace, detectPlace, usePlace } from "@/lib/location";

/** Pick a province, then a city or municipality; or let the phone find it. */
export default function ChooseLocation() {
  const { status, problem } = usePlace();
  const [province, setProvince] = useState<Province | null>(null);
  const [search, setSearch] = useState("");
  const wanted = search.trim().toLowerCase();
  const list = (province ? province.municipalities : PROVINCES).filter((x) => x.name.toLowerCase().includes(wanted));

  return (
    <Screen>
      <Button
        title="Use my location"
        busy={status === "detecting"}
        onPress={async () => {
          if ((await detectPlace()) && router.canGoBack()) router.back();
        }}
      />
      {problem ? <Notice>{problem}</Notice> : null}
      <T bold size={20}>{province ? `City or municipality in ${province.name}` : "Or choose your province"}</T>
      {province ? <Button title="Change province" variant="secondary" onPress={() => { setProvince(null); setSearch(""); }} /> : null}
      <Field label="Search" value={search} onChangeText={setSearch} autoCorrect={false} />
      {list.map((item) => (
        <Card
          style={{ paddingVertical: 14, borderRadius: 14 }}
          key={item.code}
          accessibilityRole="button"
          accessibilityLabel={item.name}
          onPress={() => {
            if (!province) {
              setProvince(item as Province);
              return setSearch("");
            }
            void choosePlace({ provinceCode: province.code, municipalityCode: item.code });
            router.back();
          }}
        >
          <T>{item.name}</T>
        </Card>
      ))}
      {list.length === 0 ? <T muted>No match. Check the spelling.</T> : null}
    </Screen>
  );
}
