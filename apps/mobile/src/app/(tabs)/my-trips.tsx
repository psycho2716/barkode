import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { delayNote, formatManila, formatPeso, manilaGreeting } from "@barkode/shared";
import { Button, Empty, Loading, Notice, Screen, Status, T } from "@/components/ui";
import { SeaHeader } from "@/components/sea";
import { Icon, Segmented, TicketCard, formatDuration } from "@/components/ticket";
import { useAuth } from "@/lib/auth";
import { must, useNow, useQuery, useRealtime } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function MyTrips() {
  const c = useColors();
  const { session, profile } = useAuth();
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const { data, error, loading, refresh } = useQuery(async () =>
    must(
      await supabase
        .from("reservations")
        .select("id, status, total_centavos, created_at, expires_at, refunded_at, trip:trips(departs_at, original_departs_at, route_id, status, vessel:vessels(name), route:routes(duration_min, origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name))), tickets(count)")
        .eq("account_id", session!.user.id)
        .order("created_at", { ascending: false })
        .limit(100),
    ),
  );
  useRealtime("my-trips", ["reservations"], refresh);
  const now = useNow();

  if (loading && !data) return <Loading />;
  const upcoming = (data ?? [])
    // A booking the company cancelled stays in view, so the passenger finds out.
    .filter((r) => (["reserved", "issued"].includes(r.status) || (r.status === "cancelled" && r.trip?.status === "cancelled")) && r.trip && new Date(r.trip.departs_at).getTime() > now - 6 * 3600_000)
    .sort((a, b) => new Date(a.trip!.departs_at).getTime() - new Date(b.trip!.departs_at).getTime());
  const past = (data ?? []).filter((r) => !upcoming.includes(r));
  const [next, ...later] = upcoming;
  const firstName = profile?.full_name?.trim().split(/\s+/)[0];

  const open = (id: string) => router.push({ pathname: "/reservation/[id]", params: { id } });
  const details = (r: (typeof upcoming)[number]) => [
    { label: "Passengers", value: String(r.tickets?.[0]?.count ?? 0) },
    { label: "Vessel", value: r.trip?.vessel?.name?.replace(/^MV\s+/i, "") ?? "—" },
    { label: "Total", value: formatPeso(r.total_centavos) },
  ];

  return (
    <Screen noHeader refreshing={loading} onRefresh={refresh} header={<SeaHeader title={firstName ?? "Welcome aboard"} sub={`${manilaGreeting(now)}. Your boarding passes are here.`} />}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Segmented value={tab} onChange={setTab} options={[{ value: "upcoming", label: "Upcoming" }, { value: "past", label: "Past" }]} />

      {tab === "upcoming" ? (
        next?.trip ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Icon name="calendar" size={18} color={c.text} />
                <T bold size={16}>{formatManila(next.trip.departs_at, "date")}</T>
              </View>
              <T bold color={c.signal}>{["departed", "arrived"].includes(next.trip.status) ? "Departed" : new Date(next.trip.departs_at).getTime() > now ? `in ${formatDuration(new Date(next.trip.departs_at).getTime() - now)}` : "Waiting to leave"}</T>
            </View>
            {delayNote(next.trip) ? <Notice>{delayNote(next.trip)}</Notice> : null}
            <View style={{ gap: 0 }}>
              <TicketCard
                tone="primary"
                from={next.trip.route?.origin?.name}
                to={next.trip.route?.destination?.name}
                departsAt={next.trip.departs_at}
                durationMin={next.trip.route?.duration_min}
                details={details(next)}
                onPress={() => open(next.id)}
                accessibilityLabel={`Next trip, ${next.trip.route?.origin?.name} to ${next.trip.route?.destination?.name}, ${formatManila(next.trip.departs_at)}. Open the boarding pass.`}
              />
              <NextStep reservation={next} now={now} onPress={() => open(next.id)} />
            </View>
            {later.length ? <T bold size={16} style={{ marginTop: 8 }}>Your other trips</T> : null}
            {later.map((r) => (
              <TicketCard
                key={r.id}
                from={r.trip?.route?.origin?.name}
                to={r.trip?.route?.destination?.name}
                departsAt={r.trip!.departs_at}
                durationMin={r.trip?.route?.duration_min}
                topRight={<Status status={r.status} />}
                details={[{ label: "Date", value: formatManila(r.trip!.departs_at, "weekday") }, ...(delayNote(r.trip!) ? [{ label: "Delayed", value: "New time" }] : details(r).slice(0, 2))]}
                onPress={() => open(r.id)}
              />
            ))}
          </>
        ) : (
          <>
            <Empty>No upcoming trips. Your next boarding pass will wait here.</Empty>
            <Button title="Find a sailing" onPress={() => router.push("/")} />
          </>
        )
      ) : past.length ? (
        past.map((r) =>
          r.trip ? (
            <TicketCard
              key={r.id}
              from={r.trip.route?.origin?.name}
              to={r.trip.route?.destination?.name}
              departsAt={r.trip.departs_at}
              durationMin={r.trip.route?.duration_min}
              topRight={<Status status={r.status} />}
              details={[{ label: "Date", value: formatManila(r.trip.departs_at, "weekday") }, ...details(r).slice(0, 1), { label: "Total", value: formatPeso(r.total_centavos) }]}
              onPress={() => open(r.id)}
              accessibilityLabel={r.status === "completed" ? "Past trip. Open to book again." : undefined}
            />
          ) : null,
        )
      ) : (
        <Empty>No past trips yet.</Empty>
      )}
    </Screen>
  );
}

/** The strip under the next ticket: what to do next, with a progress bar toward it. */
function NextStep({ reservation, now, onPress }: { reservation: { status: string; created_at: string; expires_at: string | null; trip: { departs_at: string; status: string } | null }; now: number; onPress: () => void }) {
  const c = useColors();
  const departs = new Date(reservation.trip!.departs_at).getTime();
  let title: string, right: string, from: number, to: number;
  if (reservation.trip!.status === "cancelled") {
    title = "Trip cancelled";
    to = now;
    from = new Date(reservation.created_at).getTime();
    right = "Open for details";
  } else if (reservation.status === "reserved" && reservation.expires_at) {
    title = "Pay at the booth";
    to = new Date(reservation.expires_at).getTime();
    from = new Date(reservation.created_at).getTime();
    right = to > now ? `${formatDuration(to - now)} left` : "Expired";
  } else {
    title = departs - now <= 3600_000 ? "Boarding now" : "Boarding opens";
    to = departs - 3600_000;
    from = new Date(reservation.created_at).getTime();
    right = to > now ? `in ${formatDuration(to - now)}` : "Show your QR at the gangway";
  }
  const progress = Math.min(1, Math.max(0, (now - from) / Math.max(1, to - from)));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${right}`}
      style={{ marginTop: -12, paddingTop: 22, paddingHorizontal: 16, paddingBottom: 14, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, backgroundColor: c.card, borderWidth: 1, borderTopWidth: 0, borderColor: c.border, gap: 10, zIndex: -1 }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <View>
          <T muted size={12}>Next step</T>
          <T bold size={18}>{title}</T>
        </View>
        <T bold size={16} color={reservation.status === "reserved" ? c.warning : c.signal}>{right}</T>
      </View>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: c.cardAlt, overflow: "hidden" }}>
        <View style={{ width: `${progress * 100}%`, height: 4, backgroundColor: reservation.status === "reserved" ? c.warning : c.signal }} />
      </View>
    </Pressable>
  );
}
