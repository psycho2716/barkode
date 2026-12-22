import { Link, router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { formatManila, formatPeso, MAX_PASSENGERS_PER_RESERVATION } from "@barkode/shared";
import { Button, Card, Checkbox, Choice, Field, Loading, Notice, Pill, Screen, Status, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { must, useNow, useQuery, useRealtime } from "@/lib/hooks";
import { errorText, supabase } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";

interface Quote {
  passengers: { traveler_id: string; fare: number; base_fare: number; discount_code: string; dropped_reason: string | null }[];
  total: number;
}
interface ServiceLine { serviceRateId: string; quantity: string; plate: string }

function useReserveData(id: string, from: string | undefined) {
  return useQuery(async () => {
    const trip = must(
      await supabase.from("trips").select("id, route_id, company_id, departs_at, status, company:companies(name), vessel:vessels(name), route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name))").eq("id", id).single(),
    );
    const [seats, fares, travelers, services, classes, discounts, previous] = await Promise.all([
      supabase.from("trip_availability").select("class_id, seats_left").eq("trip_id", id),
      supabase.from("fares").select("class_id, price_centavos").eq("route_id", trip.route_id),
      supabase.from("travelers").select("*").order("is_account_holder", { ascending: false }).order("created_at"),
      supabase.from("service_rates").select("id, name, price_centavos, needs_plate_number").eq("route_id", trip.route_id).eq("active", true).order("price_centavos"),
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
      return { value: cl.id, label: `${cl.name} ${formatPeso(fare)} · ${left} left`, left };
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
      return same ? { serviceRateId: same.id, quantity: String(s.quantity), plate: s.plate_number ?? "" } : null;
    })
    .filter((s): s is ServiceLine => s !== null);
  return { chosen, services };
}

function ReserveForm({ id, data, loading, refresh, suspended }: { id: string; data: Loaded; loading: boolean; refresh: () => void; suspended: boolean }) {
  const c = useColors();
  const now = useNow();
  const [chosen, setChosen] = useState<Record<string, string>>(() => prefillFrom(data).chosen); // traveler id -> class id
  const [services, setServices] = useState<ServiceLine[]>(() => prefillFrom(data).services);
  const [pricing, setPricing] = useState<{ key: string; quote: Quote | null; error: string | null } | null>(null);
  const [bookingError, setBookingError] = useState<{ key: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const classOptions = useMemo(() => classOptionsOf(data), [data]);

  const passengers = Object.entries(chosen).map(([traveler_id, class_id]) => ({ traveler_id, class_id }));
  const serviceInput = services.map((s) => ({ service_rate_id: s.serviceRateId, quantity: Number(s.quantity) || 1, plate_number: s.plate.trim() || null }));
  const key = JSON.stringify([passengers, serviceInput]);

  // Live price from the server's own fare rules.
  useEffect(() => {
    const [p, sv] = JSON.parse(key) as [typeof passengers, typeof serviceInput];
    if (!p.length) return;
    let active = true;
    const t = setTimeout(async () => {
      const { data: q, error: e } = await supabase.rpc("quote_reservation", { p_trip_id: id, p_passengers: p, p_services: sv });
      if (active) setPricing({ key, quote: e ? null : (q as unknown as Quote), error: e ? errorText(e) : null });
    }, 250);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [key, id]);
  const currentPricing = pricing?.key === key ? pricing : null;
  const shownQuote = currentPricing?.quote ?? null;
  const quoteError = bookingError?.key === key ? bookingError.message : currentPricing?.error;

  const reserve = async () => {
    setBusy(true);
    setBookingError(null);
    const { data: reservationId, error: e } = await supabase.rpc("create_reservation", { p_trip_id: id, p_passengers: passengers, p_services: serviceInput });
    setBusy(false);
    if (e) return setBookingError({ key, message: errorText(e) });
    router.replace({ pathname: "/reservation/[id]", params: { id: reservationId } });
  };

  const { trip } = data;
  const open = trip.status === "scheduled" && new Date(trip.departs_at).getTime() > now + 30 * 60_000;

  return (
    <Screen refreshing={loading} onRefresh={refresh}>
      <Stack.Screen options={{ title: `Reserve · ${formatManila(trip.departs_at, "time")}` }} />
      <Card>
        <T bold size={18}>{trip.route?.origin?.name} → {trip.route?.destination?.name}</T>
        <T bold>{formatManila(trip.departs_at)}</T>
        <T muted size={13}>{trip.vessel?.name}</T>
        <T muted size={13}>Operated by {trip.company?.name}</T>
        {!open ? <Notice>Reservations for this trip are closed. Walk-ins may still be possible at the booth.</Notice> : null}
      </Card>
      {suspended ? <Notice tone="danger">Your account is suspended from reserving after 3 ID mismatches. Ask the ferry office to review it.</Notice> : null}

      <View style={{ gap: 4 }}>
        <T bold size={18}>Passengers and seats</T>
        {data.travelers.length > 0 ? <T muted size={13}>Select each traveler, then choose their seat class.</T> : null}
      </View>
      {data.travelers.length === 0 ? (
        <Card>
          <T>Add yourself and anyone you book for. Each traveler needs a photo of a valid ID.</T>
          <Link href={{ pathname: "/traveler/[id]", params: { id: "new" } }} style={{ fontFamily: fonts.semibold, color: c.link, paddingVertical: 8 }}>Add a traveler</Link>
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
              <Status status={tr.id_status} />
            </View>
            <T muted size={13}>{disc?.name ?? "Regular"} fare requested{disc && Number(disc.percent) > 0 ? ` (−${Number(disc.percent)}% with a verified ID)` : ""}</T>
            {on ? (
              <>
                <Choice value={chosen[tr.id] ?? ""} onChange={(v) => setChosen((all) => ({ ...all, [tr.id]: v }))} options={classOptions} />
                {q ? <T>{formatPeso(q.fare)}{q.fare < q.base_fare ? `  (was ${formatPeso(q.base_fare)})` : ""}</T> : null}
                {q?.dropped_reason ? <T muted size={13}>Regular fare: {q.dropped_reason}. It updates automatically once the ID is verified.</T> : null}
              </>
            ) : null}
          </Card>
        );
      })}

      {data.services.length > 0 ? (
        <>
          <View style={{ gap: 4 }}>
            <T bold size={18}>Vehicles and cargo</T>
            <T muted size={13}>Optional. Skip this if everyone is traveling on foot.</T>
          </View>
          {services.map((s, i) => {
            const rate = data.services.find((r) => r.id === s.serviceRateId);
            return (
              <Card key={i}>
                <Choice value={s.serviceRateId} onChange={(v) => setServices(services.map((x, j) => (j === i ? { ...x, serviceRateId: v } : x)))} options={data.services.map((r) => ({ value: r.id, label: `${r.name} ${formatPeso(r.price_centavos)}` }))} />
                {rate?.needs_plate_number ? <Field label="Plate number" value={s.plate} onChangeText={(v) => setServices(services.map((x, j) => (j === i ? { ...x, plate: v.toUpperCase() } : x)))} autoCapitalize="characters" /> : null}
                <Button title="Remove" variant="secondary" onPress={() => setServices(services.filter((_, j) => j !== i))} />
              </Card>
            );
          })}
          <Button title="Add a vehicle or cargo" variant="secondary" onPress={() => setServices([...services, { serviceRateId: data.services[0]!.id, quantity: "1", plate: "" }])} />
        </>
      ) : null}

      {quoteError ? <Notice tone="danger">{quoteError}</Notice> : null}
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <T bold size={18}>Due at the booth</T>
          <T bold size={18} style={{ fontVariant: ["tabular-nums"] }}>{shownQuote ? formatPeso(shownQuote.total) : passengers.length && !currentPricing ? "Calculating…" : "—"}</T>
        </View>
        <T muted size={13}>{passengers.length === 0 ? "Select a traveler to see your total." : "Show your QR code and pay at the booth at least 30 minutes before departure."}</T>
        {passengers.length > 0 ? <Pill text={`${passengers.length} passenger${passengers.length === 1 ? "" : "s"}`} /> : null}
      </Card>
      <Button title="Reserve seats" onPress={reserve} busy={busy} disabled={!open || !passengers.length || !shownQuote || suspended} />
    </Screen>
  );
}
