import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { formatManila, formatPeso, manilaDate } from "@barkode/shared";
import { Card, Choice, Empty, Loading, Notice, Pill, Screen, Status, T, Title } from "@/components/ui";
import { must, useNow, useQuery, useRealtime } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

async function loadSchedule() {
  const now = new Date();
  const until = new Date(now.getTime() + 8 * 86_400_000).toISOString();
  const [routes, trips, seats, fares, services, classes] = await Promise.all([
    supabase.from("routes").select("id, duration_min, origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)").eq("active", true),
    supabase.from("trips").select("id, route_id, departs_at, status, vessel:vessels(name)").in("status", ["scheduled", "boarding"]).gt("departs_at", now.toISOString()).lt("departs_at", until).order("departs_at"),
    supabase.from("trip_availability").select("trip_id, class_id, seats_left").gt("departs_at", now.toISOString()).lt("departs_at", until),
    supabase.from("fares").select("route_id, class_id, price_centavos"),
    supabase.from("service_rates").select("id, route_id, name, price_centavos").eq("active", true).order("price_centavos"),
    supabase.from("accommodation_classes").select("id, name, sort_order").order("sort_order"),
  ]);
  return { routes: must(routes), trips: must(trips), seats: must(seats), fares: must(fares), services: must(services), classes: must(classes) };
}

export default function Schedule() {
  const c = useColors();
  const params = useLocalSearchParams<{ route?: string; from?: string }>();
  const [routeId, setRouteId] = useState<string>(params.route ?? "all");
  const { data, error, loading, refresh } = useQuery(loadSchedule);
  const now = useNow();
  // Seats, schedules and prices update live while the screen is open.
  useRealtime("schedule", ["trips", "trip_seat_counts", "fares", "service_rates"], refresh);

  const routeName = (id: string) => {
    const r = data?.routes.find((x) => x.id === id);
    return r ? `${r.origin?.name} → ${r.destination?.name}` : "";
  };
  const grouped = useMemo(() => {
    const out = new Map<string, NonNullable<typeof data>["trips"]>();
    for (const t of data?.trips ?? []) {
      if (routeId !== "all" && t.route_id !== routeId) continue;
      if (new Date(t.departs_at).getTime() < now + 30 * 60_000) continue; // closes 30 min before
      const day = manilaDate(new Date(t.departs_at));
      out.set(day, [...(out.get(day) ?? []), t]);
    }
    return [...out.entries()];
  }, [data, routeId, now]);

  if (loading && !data) return <Loading />;
  return (
    <Screen refreshing={loading} onRefresh={refresh}>
      <Title sub="Live seats left and fares. Reservations close 30 minutes before departure.">Ferry trips</Title>
      {params.from ? <Notice tone="success">Book again: pick a new trip and your travelers will be filled in.</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Choice
        value={routeId}
        onChange={setRouteId}
        options={[{ value: "all", label: "All routes" }, ...(data?.routes ?? []).map((r) => ({ value: r.id, label: `${r.origin?.name?.replace(" Port", "")} → ${r.destination?.name?.replace(" Port", "")}` }))]}
      />
      {routeId !== "all" && data ? (
        <Card>
          <T bold>Fares and services</T>
          {data.classes.map((cl) => {
            const f = data.fares.find((x) => x.route_id === routeId && x.class_id === cl.id);
            return f ? <T key={cl.id} muted>{cl.name}: {formatPeso(f.price_centavos)}</T> : null;
          })}
          {data.services.filter((s) => s.route_id === routeId).map((s) => (
            <T key={s.id} muted>{s.name}: {formatPeso(s.price_centavos)}</T>
          ))}
          <T muted size={12}>Student, senior citizen and PWD discounts apply once the traveler&apos;s ID is verified.</T>
        </Card>
      ) : null}
      {grouped.length === 0 && !loading ? <Empty>No trips in the next week.</Empty> : null}
      {grouped.map(([day, trips]) => (
        <View key={day} style={{ gap: 8 }}>
          <T bold muted>{formatManila(`${day}T04:00:00Z`, "weekday")}</T>
          {trips.map((t) => {
            const order = (classId: string | null) => data!.classes.findIndex((c) => c.id === classId);
            const seats = data!.seats.filter((s) => s.trip_id === t.id).sort((a, b) => order(a.class_id) - order(b.class_id));
            const total = seats.reduce((n, s) => n + (s.seats_left ?? 0), 0);
            return (
              <Card key={t.id} onPress={() => router.push({ pathname: "/trip/[id]", params: { id: t.id, ...(params.from ? { from: params.from } : {}) } })}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <T bold size={20}>{formatManila(t.departs_at, "time")}</T>
                  {total === 0 ? <Pill text="Full" tone="danger" /> : t.status === "boarding" ? <Status status="boarding" /> : null}
                </View>
                <T>{routeName(t.route_id)}</T>
                <T muted size={13}>{t.vessel?.name}</T>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 4 }}>
                  {seats.map((s) => {
                    const cl = data!.classes.find((x) => x.id === s.class_id);
                    const fare = data!.fares.find((f) => f.route_id === t.route_id && f.class_id === s.class_id);
                    return (
                      <T key={s.class_id} size={13} color={(s.seats_left ?? 0) === 0 ? c.danger : (s.seats_left ?? 0) < 10 ? c.warning : c.text}>
                        {cl?.name}: {s.seats_left} left{fare ? ` · ${formatPeso(fare.price_centavos)}` : ""}
                      </T>
                    );
                  })}
                </View>
              </Card>
            );
          })}
        </View>
      ))}
    </Screen>
  );
}
