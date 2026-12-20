import { router } from "expo-router";
import { View } from "react-native";
import { formatManila } from "@barkode/shared";
import { Button, Card, Empty, Loading, Notice, Screen, Status, T, Title } from "@/components/ui";
import { must, useQuery } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";

export default function Travelers() {
  const { data, error, loading, refresh } = useQuery(async () => {
    const [travelers, discounts] = await Promise.all([
      supabase.from("travelers").select("*").order("is_account_holder", { ascending: false }).order("created_at"),
      supabase.from("discount_types").select("id, name"),
    ]);
    return { travelers: must(travelers), discounts: must(discounts) };
  });
  if (loading && !data) return <Loading />;
  return (
    <Screen refreshing={loading} onRefresh={refresh}>
      <Title sub="You and the people you book for. Every traveler needs a photo of a valid ID.">Travelers</Title>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {data?.travelers.length === 0 ? <Empty>Add yourself first.</Empty> : null}
      {data?.travelers.map((t) => (
        <Card key={t.id} onPress={() => router.push({ pathname: "/traveler/[id]", params: { id: t.id } })}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <T bold>{t.full_name}{t.is_account_holder ? " (you)" : ""}</T>
            <Status status={t.id_status} />
          </View>
          <T muted size={13}>Born {formatManila(`${t.birth_date}T04:00:00Z`, "date")} · {data.discounts.find((d) => d.id === t.discount_type_id)?.name ?? "Regular"} fare</T>
          {t.id_status !== "verified" ? <T muted size={13}>Tap to verify the ID for discounts.</T> : null}
        </Card>
      ))}
      <Button title="Add a traveler" onPress={() => router.push({ pathname: "/traveler/[id]", params: { id: "new" } })} />
    </Screen>
  );
}
