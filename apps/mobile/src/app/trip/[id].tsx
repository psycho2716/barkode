import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { delayNote, formatManila, formatPeso, isOpenForReservation, MAX_PASSENGERS_PER_RESERVATION } from "@barkode/shared";
import { Button, Card, Checkbox, Choice, Field, Loading, Notice, Screen, T } from "@/components/ui";
import { LoadLine } from "@/components/load-line";
import { Swell } from "@/components/sea";
import { formatDuration, shortPort } from "@/components/ticket";
import { bookingNote, clockParts } from "@/lib/sailing";
import { useAuth } from "@/lib/auth";
import { must, useNow, useQuery, useRealtime } from "@/lib/hooks";
import { errorText, supabase } from "@/lib/supabase";
import { displayLine, fonts, useColors } from "@/lib/theme";

interface Quote {
  passengers: { traveler_id: string; fare: number; base_fare: number; discount_code: string; dropped_reason: string | null; free_with_vehicle?: boolean }[];
  total: number;
}
/** `driver` is the traveler who drives this vehicle. */
interface ServiceLine { serviceRateId: string; quantity: string; plate: string; driver: string }

function useReserveData(id: string, from: string | undefined) {
  return useQuery(async () => {
    const trip = must(
      await supabase.from("trips").select("id, route_id, company_id, departs_at, original_departs_at, status, company:companies(name), vessel:vessels(name), route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name), duration_min)").eq("id", id).single(),
    );
    const [seats, fares, travelers, services, classes, discounts, previous] = await Promise.all([
      supabase.from("trip_availability").select("class_id, seats_left, capacity").eq("trip_id", id),
      supabase.from("fares").select("class_id, price_centavos").eq("route_id", trip.route_id),
      supabase.from("travelers").select("*").order("is_account_holder", { ascending: false }).order("created_at"),
      supabase.from("service_rates").select("id, name, price_centavos, needs_plate_number, needs_driver, free_passengers").eq("route_id", trip.route_id).eq("active", true).order("price_centavos"),
      supabase.from("accommodation_classes").select("id, name").eq("company_id", trip.company_id).order("sort_order"),
      supabase.from("discount_types").select("id, name, code, percent").eq("company_id", trip.company_id),
      from
        ? supabase.from("reservations").select("tickets(traveler_id, class_id, status), reservation_services(service_rate_id, quantity, plate_number, service:service_rates(name))").eq("id", from).single()
        : Promise.resolve({ data: null, error: null }),
    ]);
    return { trip, seats: must(seats), fares: must(fares), travelers: must(travelers), services: must(services), classes: must(classes), discounts: must(discounts), previous: previous.data };
  }, [id, from]);
}

export default function Reserve() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const { profile } = useAuth();
  const { data, error, loading, refresh } = useReserveData(id, from);
  useRealtime(`trip-${id}`, ["trip_seat_counts"], refresh);


  if (loading && !data) return <Loading />;
  if (!data) return <Screen><Notice tone="danger">{error ?? "Trip not found."}</Notice></Screen>;
  return <ReserveForm id={id} data={data} loading={loading} refresh={refresh} suspended={!!profile?.suspended} />;
}

type Loaded = NonNullable<ReturnType<typeof useReserveData>["data"]>;

function classOptionsOf(data: Loaded) {
  return data.classes
    .filter((cl) => data.fares.some((f) => f.class_id === cl.id) && data.seats.some((s) => s.class_id === cl.id))
    .map((cl) => {
      const left = data.seats.find((s) => s.class_id === cl.id)?.seats_left ?? 0;
      const fare = data.fares.find((f) => f.class_id === cl.id)?.price_centavos ?? 0;
      return { value: cl.id, label: `${cl.name} ${formatPeso(fare)}, ${left} left`, left };
    });
}

/** Book again: copy the travelers, classes and services from the earlier reservation. */
function prefillFrom(data: Loaded): { chosen: Record<string, string>; services: ServiceLine[] } {
  const options = classOptionsOf(data);
  const chosen: Record<string, string> = {};
  for (const t of data.previous?.tickets ?? []) {
    if (t.traveler_id && data.travelers.some((x) => x.id === t.traveler_id) && options.some((o) => o.value === t.class_id)) chosen[t.traveler_id] = t.class_id;
  }
  const services = (data.previous?.reservation_services ?? [])
    .map((s) => {
      const same = data.services.find((r) => r.id === s.service_rate_id) ?? data.services.find((r) => r.name === s.service?.name);
      return same ? { serviceRateId: same.id, quantity: String(s.quantity), plate: s.plate_number ?? "", driver: "" } : null;
    })
    .filter((s): s is ServiceLine => s !== null);
  return { chosen, services };
}

function ReserveForm({ id, data, loading, refresh, suspended }: { id: string; data: Loaded; loading: boolean; refresh: () => void; suspended: boolean }) {
  const c = useColors();
  const now = useNow();
  const [chosen, setChosen] = useState<Record<string, string>>(() => prefillFrom(data).chosen); // traveler id -> class id
  const [services, setServices] = useState<ServiceLine[]>(() => prefillFrom(data).services);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const classOptions = useMemo(() => classOptionsOf(data), [data]);

  const passengers = Object.entries(chosen).map(([traveler_id, class_id]) => ({ traveler_id, class_id }));
  const needsDriver = (s: ServiceLine) => !!data.services.find((r) => r.id === s.serviceRateId)?.needs_driver;
  const serviceInput = services.map((s) => {
    const driver = passengers.findIndex((p) => p.traveler_id === s.driver);
    return {
      service_rate_id: s.serviceRateId,
      quantity: needsDriver(s) ? 1 : Number(s.quantity) || 1,
      plate_number: s.plate.trim() || null,
      driver: needsDriver(s) && driver >= 0 ? driver : null,
    };
  });
  const missingDriver = serviceInput.some((s, i) => needsDriver(services[i]!) && s.driver === null);
  const key = JSON.stringify([passengers, serviceInput]);

  // Live price from the server's own fare rules.
  useEffect(() => {
    const [p, sv] = JSON.parse(key) as [typeof passengers, typeof serviceInput];
    if (!p.length) return;
    const t = setTimeout(async () => {
      const { data: q, error: e } = await supabase.rpc("quote_reservation", { p_trip_id: id, p_passengers: p, p_services: sv });
      setQuoteError(e ? errorText(e) : null);
      setQuote(e ? null : (q as unknown as Quote));
    }, 250);
    return () => clearTimeout(t);
  }, [key, id]);
  const shownQuote = passengers.length ? quote : null;

  const reserve = async () => {
    setBusy(true);
    const { data: reservationId, error: e } = await supabase.rpc("create_reservation", { p_trip_id: id, p_passengers: passengers, p_services: serviceInput });
    setBusy(false);
    if (e) return setQuoteError(errorText(e));
    router.replace({ pathname: "/reservation/[id]", params: { id: reservationId } });
  };

  const { trip } = data;
  const open = isOpenForReservation(trip, now);
  const left = data.seats.reduce((n, x) => n + (x.seats_left ?? 0), 0);
  const capacity = data.seats.reduce((n, x) => n + (x.capacity ?? 0), 0);
  const clock = clockParts(trip.departs_at);
  const note = bookingNote(trip.departs_at, now);
  const people = `${passengers.length} passenger${passengers.length === 1 ? "" : "s"}`;

  return (
    <Screen
      refreshing={loading}
      onRefresh={refresh}
      // The total and the one action stay in reach however long the form gets.
      footer={
        <>
          {quoteError ? <Notice tone="danger">{quoteError}</Notice> : null}
          {missingDriver ? <T size={15} color={c.warning}>Choose who drives each vehicle.</T> : null}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 12 }}>
            <T size={15} muted>{passengers.length ? people : "Select who is travelling"}</T>
            <Text style={{ fontFamily: fonts.display, fontSize: 31, color: c.text, fontVariant: ["tabular-nums"] }}>{shownQuote ? formatPeso(shownQuote.total) : "₱0.00"}</Text>
          </View>
          <Button title="Reserve" onPress={reserve} busy={busy} disabled={!open || !passengers.length || !shownQuote || suspended || missingDriver} />
          <T size={13} muted style={{ textAlign: "center" }}>Pay at the booth when you show your QR code.</T>
        </>
      }
    >
      <Stack.Screen options={{ title: "Your sailing" }} />
      <View style={{ marginHorizontal: -16, marginTop: -16, backgroundColor: c.card }}>
      <View style={{ gap: 12, padding: 16, paddingBottom: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 53, lineHeight: displayLine(53), color: c.text, fontVariant: ["tabular-nums"] }}>{clock.time}</Text>
          <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.text2, paddingBottom: 6 }}>{clock.half}</Text>
        </View>
        <View>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: displayLine(26), color: c.text }}>{shortPort(trip.route?.origin?.name)} to {shortPort(trip.route?.destination?.name)}</Text>
          <T color={c.text2}>{formatManila(trip.departs_at, "weekday")}{trip.route?.duration_min ? `, ${formatDuration(trip.route.duration_min * 60_000)} crossing` : ""}</T>
          <T color={c.muted}>{trip.vessel?.name}, {trip.company?.name}</T>
          {delayNote(trip) ? <T bold color={c.warning}>{delayNote(trip)}</T> : null}
        </View>
        <LoadLine taken={capacity - left} capacity={capacity} height={28} note={open && left > 0 ? note.text : undefined} />
        {!open ? <Notice>Reservations for this trip are closed. Walk-ins may still be possible at the booth.</Notice> : null}
      </View>
      <Swell below={c.background} />
      </View>
      {suspended ? <Notice tone="danger">Your account is suspended from reserving. Ask the ferry office to review it.</Notice> : null}

      <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 24, color: c.text, marginTop: 8 }}>Who is travelling?</Text>
      {data.services.some((s) => s.free_passengers > 0) ? <T muted size={13}>Bringing a vehicle? Its driver rides free, and any other free place goes to the next traveler you selected.</T> : null}
      {data.travelers.length === 0 ? (
        <Card>
          <T>Add yourself and anyone you book for. For a discount, bring a valid ID to the booth.</T>
          <Button title="Add a traveler" variant="secondary" onPress={() => router.push({ pathname: "/traveler/[id]", params: { id: "new" } })} />
        </Card>
      ) : null}
      {data.travelers.map((tr) => {
        const on = tr.id in chosen;
        const disc = data.discounts.find((d) => d.code === tr.discount_code);
        const q = shownQuote?.passengers.find((p) => p.traveler_id === tr.id);
        return (
          <Card key={tr.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${tr.full_name}, ${on ? "travelling" : "not travelling"}`} onPress={() => setChosen((all) => {
            const next = { ...all };
            if (on) delete next[tr.id];
            else if (Object.keys(next).length < MAX_PASSENGERS_PER_RESERVATION) next[tr.id] = classOptions.find((o) => o.left > 0)?.value ?? classOptions[0]?.value ?? "";
            return next;
          })}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Checkbox checked={on} label={tr.full_name} />
            </View>
            <T muted size={13}>{disc?.name ?? "Regular"} fare requested{disc && Number(disc.percent) > 0 ? ` (−${Number(disc.percent)}%, ID checked at the booth)` : ""}</T>
            {on ? (
              <>
                <Choice value={chosen[tr.id] ?? ""} onChange={(v) => setChosen((all) => ({ ...all, [tr.id]: v }))} options={classOptions} />
                {q ? <T>{formatPeso(q.fare)}{q.fare < q.base_fare ? `  (was ${formatPeso(q.base_fare)})` : ""}</T> : null}
                {q?.free_with_vehicle ? <T muted size={13}>Free with your vehicle. An upgraded class costs the difference.</T> : null}
                {q?.dropped_reason ? <T muted size={13}>Regular fare: {q.dropped_reason}.</T> : null}
              </>
            ) : null}
          </Card>
        );
      })}

      {data.services.length > 0 ? (
        <>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 24, color: c.text, marginTop: 8 }}>Bringing a vehicle or cargo?</Text>
          {services.map((s, i) => {
            const rate = data.services.find((r) => r.id === s.serviceRateId);
            return (
              <Card key={i}>
                <Choice value={s.serviceRateId} onChange={(v) => setServices(services.map((x, j) => (j === i ? { ...x, serviceRateId: v } : x)))} options={data.services.map((r) => ({ value: r.id, label: `${r.name} ${formatPeso(r.price_centavos)}${r.free_passengers ? `, ${r.free_passengers} free` : ""}` }))} />
                {rate?.needs_plate_number ? <Field label="Plate number" value={s.plate} onChangeText={(v) => setServices(services.map((x, j) => (j === i ? { ...x, plate: v.toUpperCase() } : x)))} autoCapitalize="characters" /> : null}
                {rate?.needs_driver ? (
                  passengers.length ? (
                    <Choice
                      label="Who drives it?"
                      value={s.driver}
                      onChange={(v) => setServices(services.map((x, j) => (j === i ? { ...x, driver: v } : x)))}
                      options={passengers.map((p) => ({ value: p.traveler_id, label: data.travelers.find((t) => t.id === p.traveler_id)?.full_name ?? "Traveler" }))}
                    />
                  ) : <T muted size={13}>Select who is travelling, then choose the driver.</T>
                ) : null}
                <Button title="Remove" variant="secondary" onPress={() => setServices(services.filter((_, j) => j !== i))} />
              </Card>
            );
          })}
          <Button title="Add a vehicle or cargo" variant="secondary" onPress={() => setServices([...services, { serviceRateId: data.services[0]!.id, quantity: "1", plate: "", driver: "" }])} />
        </>
      ) : null}

    </Screen>
  );
}
