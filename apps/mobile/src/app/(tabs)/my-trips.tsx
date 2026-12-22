import { router } from "expo-router";
import { View } from "react-native";
import { formatManila, formatPeso } from "@barkode/shared";
import { Button, Card, Empty, Loading, Notice, Screen, Status, T, Title } from "@/components/ui";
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
  const upcoming = (data ?? [])
    .filter((r) => ["reserved", "issued"].includes(r.status) && r.trip && new Date(r.trip.departs_at).getTime() > now - 6 * 3600_000)
    .sort((a, b) => (a.trip?.departs_at ?? "").localeCompare(b.trip?.departs_at ?? ""));
  const past = (data ?? []).filter((r) => !upcoming.includes(r));

  const row = (r: (typeof upcoming)[number]) => {
    const count = r.tickets?.[0]?.count ?? 0;
    const action = r.status === "reserved" ? "View QR and payment deadline" : r.status === "issued" ? "View boarding pass" : r.status === "completed" ? "View trip or book again" : "View reservation";
    return (
    <Card key={r.id} onPress={() => router.push({ pathname: "/reservation/[id]", params: { id: r.id } })}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
        <T bold size={17}>{r.trip?.route?.origin?.name} → {r.trip?.route?.destination?.name}</T>
        <Status status={r.status} />
      </View>
      <T>{r.trip ? formatManila(r.trip.departs_at) : ""}</T>
      <T muted size={13}>{count} passenger{count === 1 ? "" : "s"} · {formatPeso(r.total_centavos)}</T>
      <T bold size={14}>{action}</T>
    </Card>
    );
  };

  return (
    <Screen headerless refreshing={loading} onRefresh={refresh}>
      <Title sub="Open a reservation to see its QR code or trip details.">My trips</Title>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <T bold muted>Upcoming</T>
      {upcoming.length ? upcoming.map(row) : (
        <Card>
          <Empty>No upcoming trips.</Empty>
          <Button title="Find a ferry" onPress={() => router.navigate("/")} />
        </Card>
      )}
      {past.length ? <T bold muted>Past and cancelled</T> : null}
      {past.map(row)}
    </Screen>
  );
}
