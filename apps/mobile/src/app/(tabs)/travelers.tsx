import { router } from "expo-router";
import { Text, View } from "react-native";
import { DISCOUNT_LABELS, formatManila } from "@barkode/shared";
import { Button, Card, Empty, Loading, Notice, Pill, Screen, T } from "@/components/ui";
import { SeaHeader } from "@/components/sea";
import { fonts, useColors } from "@/lib/theme";
import { must, useQuery } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";

export default function Travelers() {
  const c = useColors();
  const { data, error, loading, refresh } = useQuery(async () => {
    const travelers = await supabase.from("travelers").select("*, id_verifications(id)").order("is_account_holder", { ascending: false }).order("created_at");
    return { travelers: must(travelers) };
  });
  if (loading && !data) return <Loading />;
  return (
    <Screen noHeader refreshing={loading} onRefresh={refresh} header={<SeaHeader title="Travelers" sub="You and the people you book for. For a discount, bring a valid ID to the booth." />}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {data?.travelers.length === 0 ? <Empty>Add yourself first.</Empty> : null}
      {data?.travelers.map((t) => (
        <Card key={t.id} onPress={() => router.push({ pathname: "/traveler/[id]", params: { id: t.id } })}>
          <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.shallows, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.text }}>{t.full_name.trim().charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <T bold size={17}>{t.full_name}{t.is_account_holder ? " (you)" : ""}</T>
              <T muted size={14}>Born {formatManila(`${t.birth_date}T04:00:00Z`, "date")}</T>
              <T muted size={14}>{t.id_verifications.length ? "ID photo added" : "No ID photo yet"}</T>
              <Pill tone={t.discount_code === "regular" ? "muted" : "primary"} text={`${DISCOUNT_LABELS[t.discount_code as keyof typeof DISCOUNT_LABELS] ?? "Regular"} fare`} />
            </View>
          </View>
        </Card>
      ))}
      <Button title="Add a traveler" onPress={() => router.push({ pathname: "/traveler/[id]", params: { id: "new" } })} />
    </Screen>
  );
}
