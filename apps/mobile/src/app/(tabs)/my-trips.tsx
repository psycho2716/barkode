import { router } from "expo-router";
import { View } from "react-native";
import { formatManila, formatPeso } from "@barkode/shared";
import { Card, Empty, Loading, Notice, Screen, Status, T, Title } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { must, useNow, useQuery, useRealtime } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";

export default function MyTrips() {
  const { session } = useAuth();
  const { data, error, loading, refresh } = useQuery(async () =>
    must(
      await supabase
        .from("reservations")
        .select("id, status, total_centavos, created_at, trip:trips(departs_at, route_id, route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name))), tickets(count)")
        .eq("account_id", session!.user.id)
        .order("created_at", { ascending: false })
        .limit(100),
    ),
  );
  useRealtime("my-trips", ["reservations"], refresh);
  const now = useNow();

  if (loading && !data) return <Loading />;
  const upcoming = (data ?? []).filter((r) => ["reserved", "issued"].includes(r.status) && r.trip && new Date(r.trip.departs_at).getTime() > now - 6 * 3600_000);
  const past = (data ?? []).filter((r) => !upcoming.includes(r));

  const row = (r: (typeof upcoming)[number]) => (
    <Card key={r.id} onPress={() => router.push({ pathname: "/reservation/[id]", params: { id: r.id } })}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <T bold>{r.trip?.route?.origin?.name} → {r.trip?.route?.destination?.name}</T>
        <Status status={r.status} />
      </View>
      <T>{r.trip ? formatManila(r.trip.departs_at) : ""}</T>
      <T muted size={13}>{r.tickets?.[0]?.count ?? 0} passenger(s) · {formatPeso(r.total_centavos)}{r.status === "completed" ? " · tap to book again" : ""}</T>
    </Card>
  );

  return (
    <Screen headerless refreshing={loading} onRefresh={refresh}>
      <Title>My trips</Title>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <T bold muted>Upcoming</T>
      {upcoming.length ? upcoming.map(row) : <Empty>No upcoming trips. Reserve one from the Trips tab.</Empty>}
      {past.length ? <T bold muted>Past and cancelled</T> : null}
      {past.map(row)}
    </Screen>
  );
}
