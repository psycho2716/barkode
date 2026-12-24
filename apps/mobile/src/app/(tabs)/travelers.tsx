import { router } from "expo-router";
import { View } from "react-native";
import { DISCOUNT_LABELS, formatManila } from "@barkode/shared";
import { Button, Card, Empty, Loading, Notice, Screen, T, Title } from "@/components/ui";
import { must, useQuery } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";

export default function Travelers() {
  const { data, error, loading, refresh } = useQuery(async () => {
    const travelers = await supabase.from("travelers").select("*, id_verifications(id)").order("is_account_holder", { ascending: false }).order("created_at");
    return { travelers: must(travelers) };
  });
  if (loading && !data) return <Loading />;
  return (
    <Screen noHeader refreshing={loading} onRefresh={refresh}>
      <Title sub="You and the people you book for. For a discount, bring a valid ID to the booth.">Travelers</Title>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {data?.travelers.length === 0 ? <Empty>Add yourself first.</Empty> : null}
      {data?.travelers.map((t) => (
        <Card key={t.id} onPress={() => router.push({ pathname: "/traveler/[id]", params: { id: t.id } })}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <T bold>{t.full_name}{t.is_account_holder ? " (you)" : ""}</T>
          </View>
          <T muted size={13}>Born {formatManila(`${t.birth_date}T04:00:00Z`, "date")} · {DISCOUNT_LABELS[t.discount_code as keyof typeof DISCOUNT_LABELS] ?? "Regular"} fare</T>
          <T muted size={13}>{t.id_verifications.length ? "ID photo added" : "No ID photo yet"}</T>
        </Card>
      ))}
      <Button title="Add a traveler" onPress={() => router.push({ pathname: "/traveler/[id]", params: { id: "new" } })} />
    </Screen>
  );
}
