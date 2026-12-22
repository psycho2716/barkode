import { router } from "expo-router";
import { View } from "react-native";
import { DISCOUNT_LABELS, formatManila } from "@barkode/shared";
import { Button, Card, Empty, Loading, Notice, Screen, Status, T, Title } from "@/components/ui";
import { must, useQuery } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";

export default function Travelers() {
  const { data, error, loading, refresh } = useQuery(async () => {
    const travelers = await supabase.from("travelers").select("*").order("is_account_holder", { ascending: false }).order("created_at");
    return { travelers: must(travelers) };
  });
  if (loading && !data) return <Loading />;
  return (
    <Screen headerless refreshing={loading} onRefresh={refresh}>
      <Title sub="Save the people you book for. Open a traveler to edit their details or check their ID.">Travelers</Title>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {data?.travelers.length === 0 ? <Empty>Add yourself first, then add anyone who travels with you.</Empty> : null}
      {data?.travelers.map((t) => (
        <Card key={t.id} onPress={() => router.push({ pathname: "/traveler/[id]", params: { id: t.id } })}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <T bold>{t.full_name}{t.is_account_holder ? " (you)" : ""}</T>
            <Status status={t.id_status} />
          </View>
          <T muted size={13}>Born {formatManila(`${t.birth_date}T04:00:00Z`, "date")} · {DISCOUNT_LABELS[t.discount_code as keyof typeof DISCOUNT_LABELS] ?? "Regular"} fare</T>
          {t.id_status !== "verified" ? <T muted size={13}>Tap to verify the ID for discounts.</T> : null}
        </Card>
      ))}
      <Button title="Add a traveler" onPress={() => router.push({ pathname: "/traveler/[id]", params: { id: "new" } })} />
    </Screen>
  );
}
