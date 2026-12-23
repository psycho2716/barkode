import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { formatManila, formatPeso, manilaDate } from "@barkode/shared";
import { placeNames } from "@barkode/shared/places";
import { Button, Card, Empty, Loading, Notice, Pill, Screen, Status, T } from "@/components/ui";
import { Icon, TicketCard } from "@/components/ticket";
import { must, useNow, useQuery, useRealtime } from "@/lib/hooks";
import { usePlace } from "@/lib/location";
import { supabase } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";

async function loadSchedule() {
  const now = new Date();
  const until = new Date(now.getTime() + 8 * 86_400_000).toISOString();
  const [routes, trips, seats, fares, services, classes, branches] = await Promise.all([
    supabase.from("routes").select("id, origin_port_id, destination_port_id, duration_min, origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)").eq("active", true),
    supabase.from("trips").select("id, route_id, company_id, departs_at, status, company:companies(name), vessel:vessels(name)").in("status", ["scheduled", "boarding"]).gt("departs_at", now.toISOString()).lt("departs_at", until).order("departs_at"),
    supabase.from("trip_availability").select("trip_id, class_id, seats_left").gt("departs_at", now.toISOString()).lt("departs_at", until),
    supabase.from("fares").select("route_id, class_id, price_centavos"),
    supabase.from("service_rates").select("id, route_id, name, price_centavos").eq("active", true).order("price_centavos"),
    supabase.from("accommodation_classes").select("id, name, sort_order").order("sort_order"),
    supabase.from("company_branches").select("id, company_id, name, province_code, municipality_code, branch_routes(route_id)").eq("active", true),
  ]);
  return { routes: must(routes), trips: must(trips), seats: must(seats), fares: must(fares), services: must(services), classes: must(classes), branches: must(branches) };
}

export default function Schedule() {
  const c = useColors();
  const params = useLocalSearchParams<{ route?: string; from?: string }>();
  const { data, error, loading, refresh } = useQuery(loadSchedule);
  const now = useNow();
  // Seats, schedules and prices update live while the screen is open.
  useRealtime("schedule", ["trips", "trip_seat_counts", "fares", "service_rates"], refresh);
  const location = usePlace();
  const place = location.place;
  const placeName = place ? placeNames(place) : null;

  // Search by port pair: several companies can sail the same crossing. "Book again" passes a route id.
  const [picked, setPicked] = useState<{ from: string | null; to: string | null } | null>(null);
  const [open, setOpen] = useState<"from" | "to" | null>(null);
  const bookAgain = data?.routes.find((r) => r.id === params.route);
  // Only sailings handled by a branch in the passenger's own city or municipality. "Book again" keeps its route.
  const local = useMemo(() => {
    const branches = (data?.branches ?? []).filter((b) => b.province_code === place?.provinceCode && b.municipality_code === place?.municipalityCode);
    const branchFor = (companyId: string, routeId: string) => branches.find((b) => b.company_id === companyId && b.branch_routes.some((l) => l.route_id === routeId));
    const trips = (data?.trips ?? []).filter((t) => t.route_id === params.route || branchFor(t.company_id, t.route_id));
    const routeIds = new Set(branches.flatMap((b) => b.branch_routes.map((l) => l.route_id)));
    if (params.route) routeIds.add(params.route);
    return { trips, routes: (data?.routes ?? []).filter((r) => routeIds.has(r.id)), branchFor };
  }, [data, place, params.route]);
  const from = picked ? picked.from : (bookAgain?.origin_port_id ?? null);
  const to = picked ? picked.to : (bookAgain?.destination_port_id ?? null);
  const set = (next: { from: string | null; to: string | null }) => {
    setPicked(next);
    setOpen(null);
  };

  const ports = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of local.routes) {
      if (r.origin?.name) m.set(r.origin_port_id, r.origin.name);
      if (r.destination?.name) m.set(r.destination_port_id, r.destination.name);
    }
    return m;
  }, [local]);
  const origins = [...new Set(local.routes.map((r) => r.origin_port_id))];
  const destinations = [...new Set(local.routes.filter((r) => !from || r.origin_port_id === from).map((r) => r.destination_port_id))];
  const routeById = useMemo(() => new Map(local.routes.map((r) => [r.id, r])), [local]);
  const matches = (routeId: string) => {
    const r = routeById.get(routeId);
    return !!r && (!from || r.origin_port_id === from) && (!to || r.destination_port_id === to);
  };

  const grouped = useMemo(() => {
    const out = new Map<string, NonNullable<typeof data>["trips"]>();
    for (const t of local.trips) {
      const r = routeById.get(t.route_id);
      if (!r || (from && r.origin_port_id !== from) || (to && r.destination_port_id !== to)) continue;
      if (new Date(t.departs_at).getTime() < now + 30 * 60_000) continue; // closes 30 min before
      const day = manilaDate(new Date(t.departs_at));
      out.set(day, [...(out.get(day) ?? []), t]);
    }
    return [...out.entries()];
  }, [local, from, to, now, routeById]);

  if ((loading && !data) || location.status === "loading") return <Loading />;
  const portList = (which: "from" | "to") => {
    const ids = which === "from" ? origins : destinations;
    const current = which === "from" ? from : to;
    return (
      <View style={{ borderTopWidth: 1, borderColor: c.border }}>
        {[null, ...ids].map((pid) => (
          <Pressable
            key={pid ?? "any"}
            accessibilityRole="radio"
            accessibilityState={{ selected: current === pid }}
            onPress={() => set(which === "from" ? { from: pid, to: pid && to && !local.routes.some((r) => r.origin_port_id === pid && r.destination_port_id === to) ? null : to } : { from, to: pid })}
            style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", paddingHorizontal: 4, backgroundColor: pressed ? c.cardAlt : undefined })}
          >
            <T bold={current === pid} color={current === pid ? c.link : c.text}>{pid ? ports.get(pid) : which === "from" ? "Any port" : "Anywhere"}</T>
          </Pressable>
        ))}
      </View>
    );
  };
  const field = (which: "from" | "to") => {
    const id = which === "from" ? from : to;
    return (
      <Pressable
        onPress={() => setOpen(open === which ? null : which)}
        accessibilityRole="button"
        accessibilityLabel={`${which === "from" ? "From" : "To"}: ${id ? ports.get(id) : "any port"}. Change.`}
        style={{ paddingVertical: 10, gap: 2 }}
      >
        <T muted size={12}>{which === "from" ? "From" : "To"}</T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 20, color: id ? c.text : c.muted }}>{id ? ports.get(id) : which === "from" ? "Any port" : "Anywhere"}</Text>
          <Icon name="down" size={16} color={c.muted} />
        </View>
      </Pressable>
    );
  };

  return (
    <Screen noHeader refreshing={loading} onRefresh={refresh}>
      <View style={{ gap: 2, marginTop: 4 }}>
        <T muted size={14}>Live seats and fares</T>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.semibold, fontSize: 24, color: c.text, letterSpacing: -0.3 }}>Book a ferry</Text>
      </View>
      <Pressable
        onPress={() => router.push("/location")}
        accessibilityRole="button"
        accessibilityLabel={`Location: ${placeName ? `${placeName.municipality}, ${placeName.province}` : "not set"}. Change.`}
        style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 }}
      >
        <T bold color={c.link}>
          {location.status === "detecting" ? "Finding your location…" : placeName ? `${placeName.municipality}, ${placeName.province}` : "Choose your location"}
        </T>
        <Icon name="down" size={16} color={c.link} />
      </Pressable>
      {!placeName && location.problem ? <Notice>{location.problem}</Notice> : null}
      {params.from ? <Notice tone="success">Book again: pick a new trip and your travelers will be filled in.</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Card style={{ paddingVertical: 4, gap: 0, borderRadius: 16 }}>
        {field("from")}
        {open === "from" ? portList("from") : null}
        <View style={{ height: 1, backgroundColor: c.border, marginRight: 56 }} />
        <Pressable
          onPress={() => set({ from: to, to: from })}
          accessibilityRole="button"
          accessibilityLabel="Swap from and to"
          style={({ pressed }) => ({ position: "absolute", right: 14, top: 44, width: 44, height: 44, borderRadius: 22, backgroundColor: pressed ? c.link : c.primary, alignItems: "center", justifyContent: "center", zIndex: 2 })}
        >
          <Icon name="swap" size={20} color={c.primaryText} />
        </Pressable>
        {field("to")}
        {open === "to" ? portList("to") : null}
      </Card>

      {from && to && data
        ? local.routes
            .filter((r) => matches(r.id))
            .map((r) => (
              <Card key={r.id}>
                <T bold>{data.trips.find((t) => t.route_id === r.id)?.company?.name ?? "Fares and services"}</T>
                {data.classes.map((cl) => {
                  const f = data.fares.find((x) => x.route_id === r.id && x.class_id === cl.id);
                  return f ? <T key={cl.id} muted>{cl.name}: {formatPeso(f.price_centavos)}</T> : null;
                })}
                {data.services.filter((sv) => sv.route_id === r.id).map((sv) => (
                  <T key={sv.id} muted>{sv.name}: {formatPeso(sv.price_centavos)}</T>
                ))}
                <T muted size={12}>Student, senior citizen and PWD discounts: bring a valid ID to the booth.</T>
              </Card>
            ))
        : null}
      {data ? <T muted size={13}>Reservations close 30 minutes before departure.</T> : null}
      {data && grouped.length === 0 && !loading && !error && location.status === "ready" ? (
        <Card>
          <Empty>
            {local.routes.length === 0
              ? placeName ? `No ferry branch in ${placeName.municipality} yet.` : "Choose your city or municipality to see sailings."
              : from || to ? "No bookable trips for this crossing. Choose Any port and Anywhere to see other departures." : "No bookable trips in the next week. Check back for new departures."}
          </Empty>
          {local.routes.length === 0 ? <Button title="Change location" onPress={() => router.push("/location")} /> : null}
        </Card>
      ) : null}
      {grouped.map(([day, trips]) => (
        <View key={day} style={{ gap: 10 }}>
          <T bold size={16}>{formatManila(`${day}T04:00:00Z`, "weekday")}</T>
          {trips.map((t) => {
            const r = routeById.get(t.route_id);
            const branch = local.branchFor(t.company_id, t.route_id);
            const order = (classId: string | null) => data!.classes.findIndex((x) => x.id === classId);
            const seats = data!.seats.filter((x) => x.trip_id === t.id).sort((a, b) => order(a.class_id) - order(b.class_id));
            const total = seats.reduce((n, x) => n + (x.seats_left ?? 0), 0);
            const prices = data!.fares.filter((f) => f.route_id === t.route_id).map((f) => f.price_centavos);
            return (
              <TicketCard
                key={t.id}
                from={r?.origin?.name}
                to={r?.destination?.name}
                departsAt={t.departs_at}
                durationMin={r?.duration_min}
                topRight={total === 0 ? <Pill text="Full" tone="danger" /> : t.status === "boarding" ? <Status status="boarding" /> : undefined}
                details={[
                  { label: branch?.name ?? "Ferry line", value: t.company?.name ?? "—" },
                  { label: "Seats left", value: <T bold size={14} color={total === 0 ? c.danger : total < 20 ? c.warning : c.text}>{String(total)}</T> },
                  { label: "From", value: prices.length ? formatPeso(Math.min(...prices)) : "—" },
                ]}
                onPress={() => router.push({ pathname: "/trip/[id]", params: { id: t.id, ...(params.from ? { from: params.from } : {}) } })}
                accessibilityLabel={`${r?.origin?.name} to ${r?.destination?.name}, ${formatManila(t.departs_at)}, ${t.company?.name}, ${total} seats left. Reserve.`}
              />
            );
          })}
        </View>
      ))}
    </Screen>
  );
}
