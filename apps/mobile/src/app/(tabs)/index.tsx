import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { delayNote, formatManila, formatPeso, isOpenForReservation, manilaDate } from "@barkode/shared";
import { placeNames } from "@barkode/shared/places";
import { Button, Card, Empty, Loading, Notice, Screen, T } from "@/components/ui";
import { formatDuration, Icon, shortPort } from "@/components/ticket";
import { LoadLine } from "@/components/load-line";
import { SeaHeader } from "@/components/sea";
import { must, useNow, useQuery, useRealtime } from "@/lib/hooks";
import { usePlace } from "@/lib/location";
import { bookingNote, clockParts } from "@/lib/sailing";
import { supabase } from "@/lib/supabase";
import { displayLine, fonts, useColors } from "@/lib/theme";

async function loadSchedule() {
  const now = new Date();
  const until = new Date(now.getTime() + 8 * 86_400_000).toISOString();
  const [routes, trips, seats, fares, services, classes, branches] = await Promise.all([
    supabase.from("routes").select("id, origin_port_id, destination_port_id, duration_min, origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)").eq("active", true),
    supabase.from("trips").select("id, route_id, company_id, departs_at, original_departs_at, status, company:companies(name), vessel:vessels(name)").in("status", ["scheduled", "boarding"]).gt("departs_at", now.toISOString()).lt("departs_at", until).order("departs_at"),
    supabase.from("trip_availability").select("trip_id, class_id, seats_left, capacity, taken").gt("departs_at", now.toISOString()).lt("departs_at", until),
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
      if (!isOpenForReservation(t, now)) continue;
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
          <Text style={{ fontFamily: fonts.display, fontSize: 22, color: id ? c.text : c.muted }}>{id ? ports.get(id) : which === "from" ? "Any port" : "Anywhere"}</Text>
          <Icon name="down" size={16} color={c.muted} />
        </View>
      </Pressable>
    );
  };

  const today = manilaDate(new Date(now));
  const tomorrow = manilaDate(new Date(now + 86_400_000));
  const dayName = (day: string) => {
    const date = formatManila(`${day}T04:00:00Z`, "weekday");
    return day === today ? `Today, ${date}` : day === tomorrow ? `Tomorrow, ${date}` : date;
  };
  const where = location.status === "detecting" ? "Finding your location…" : placeName ? `${placeName.municipality}, ${placeName.province}` : "Choose your location";

  return (
    <Screen
      noHeader
      refreshing={loading}
      onRefresh={refresh}
      header={
        <SeaHeader title="Book a ferry">
          <Pressable
            onPress={() => router.push("/location")}
            accessibilityRole="button"
            accessibilityLabel={`Location: ${placeName ? `${placeName.municipality}, ${placeName.province}` : "not set"}. Change.`}
            style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}
          >
            <Icon name="pin" size={18} color={c.sunrise} />
            <Text style={{ fontFamily: fonts.display, fontSize: 20, color: c.primaryText, flexShrink: 1 }}>{where}</Text>
            <Icon name="down" size={18} color={c.primaryText} />
          </Pressable>
        </SeaHeader>
      }
    >
      {!placeName && location.problem ? <Notice>{location.problem}</Notice> : null}
      {params.from ? <Notice tone="success">Book again: pick a new trip and your travelers will be filled in.</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Card style={{ paddingVertical: 0, gap: 0, borderRadius: 14, borderColor: c.borderStrong }}>
        {field("from")}
        {open === "from" ? portList("from") : null}
        <View style={{ height: 1, backgroundColor: c.border, marginRight: 56 }} />
        <Pressable
          onPress={() => set({ from: to, to: from })}
          accessibilityRole="button"
          accessibilityLabel="Swap from and to"
          style={({ pressed }) => ({ position: "absolute", right: 14, top: 38, width: 48, height: 48, borderRadius: 24, backgroundColor: pressed ? c.link : c.primary, alignItems: "center", justifyContent: "center", zIndex: 2 })}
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
        <View key={day} style={{ marginHorizontal: -16 }}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 20, color: c.text, paddingHorizontal: 16, paddingVertical: 8 }}>{dayName(day)}</Text>
          <View style={{ backgroundColor: c.card, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.borderStrong }}>
            {trips.map((t, i) => {
              const r = routeById.get(t.route_id);
              const branch = local.branchFor(t.company_id, t.route_id);
              const seats = data!.seats.filter((x) => x.trip_id === t.id);
              const left = seats.reduce((n, x) => n + (x.seats_left ?? 0), 0);
              const capacity = seats.reduce((n, x) => n + (x.capacity ?? 0), 0);
              const prices = data!.fares.filter((f) => f.route_id === t.route_id).map((f) => f.price_centavos);
              const clock = clockParts(t.departs_at);
              const note = bookingNote(t.departs_at, now);
              return (
                <Pressable
                  key={t.id}
                  onPress={() => router.push({ pathname: "/trip/[id]", params: { id: t.id, ...(params.from ? { from: params.from } : {}) } })}
                  accessibilityRole="button"
                  // The Android tester journey finds a sailing by the end of this sentence.
                  accessibilityLabel={`${r?.origin?.name} to ${r?.destination?.name}, ${formatManila(t.departs_at)}, ${t.company?.name}, ${delayNote(t) ? `${delayNote(t)}, ` : ""}${note.text}, ${left} seats left. Reserve.`}
                  android_ripple={{ color: c.cardAlt }}
                  style={({ pressed }) => ({ padding: 16, gap: 10, borderTopWidth: i ? 1 : 0, borderColor: c.borderStrong, backgroundColor: pressed ? c.cardAlt : c.card })}
                >
                  <View style={{ flexDirection: "row", gap: 14 }}>
                    <View style={{ minWidth: 76 }}>
                      <Text style={{ fontFamily: fonts.display, fontSize: 34, lineHeight: displayLine(34), color: c.text, fontVariant: ["tabular-nums"] }}>{clock.time}</Text>
                      <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text2 }}>{clock.half}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: fonts.display, fontSize: 23, lineHeight: displayLine(23), color: c.text }}>{shortPort(r?.origin?.name)} to {shortPort(r?.destination?.name)}</Text>
                      <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: c.text2 }}>{t.company?.name}</Text>
                      <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: c.muted }}>
                        {[branch?.name, r?.duration_min ? formatDuration(r.duration_min * 60_000) : null, t.status === "boarding" ? "boarding now" : null].filter(Boolean).join(", ")}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={{ fontFamily: fonts.display, fontSize: 24, color: c.text, fontVariant: ["tabular-nums"] }}>{prices.length ? formatPeso(Math.min(...prices)).replace(".00", "") : "—"}</Text>
                      <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: c.muted }}>from</Text>
                    </View>
                  </View>
                  {delayNote(t) ? <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.warning }}>{delayNote(t)}</Text> : null}
                  <LoadLine taken={capacity - left} capacity={capacity} note={note.urgent || left === 0 ? undefined : note.text} />
                  {note.urgent && left > 0 ? (
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.warning, backgroundColor: c.warningSoft, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 }}>{note.text}</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </Screen>
  );
}
