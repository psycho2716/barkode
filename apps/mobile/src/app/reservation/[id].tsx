import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { delayNote, formatManila, formatPeso } from "@barkode/shared";
import { useConfirm } from "@/components/confirm";
import { Button, Card, Loading, Notice, Screen, Status, T } from "@/components/ui";
import { Perforation, TicketCard } from "@/components/ticket";
import { useColors } from "@/lib/theme";
import { must, useQuery, useRealtime } from "@/lib/hooks";
import { errorText, supabase } from "@/lib/supabase";

export default function ReservationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const c = useColors();
  const { data, error, loading, refresh } = useQuery(async () => {
    const [reservation, tickets, services] = await Promise.all([
      supabase
        .from("reservations")
        .select("*, company:companies(name, contact_phone), trip:trips(id, route_id, departs_at, original_departs_at, status, vessel:vessels(name), route:routes(duration_min, origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)))")
        .eq("id", id)
        .single(),
      supabase.from("tickets").select("id, full_name, age, fare_centavos, free_with_vehicle, status, class:accommodation_classes(name), discount:discount_types(name, code)").eq("reservation_id", id).order("created_at"),
      supabase.from("reservation_services").select("name, quantity, plate_number, price_centavos, driver_ticket_id").eq("reservation_id", id),
    ]);
    const found = must(reservation);
    // The branch that handles this sailing, to know where to go or call.
    const { data: branches } = await supabase
      .from("company_branches")
      .select("name, address, municipality, province, phone, branch_routes!inner(route_id)")
      .eq("company_id", found.company_id)
      .eq("branch_routes.route_id", found.trip!.route_id);
    return { ...found, branches: branches ?? [], tickets: must(tickets), reservation_services: must(services) };
  }, [id]);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const confirm = useConfirm();
  // Issued at the booth, boarded, or a traveler's details changed: refresh, and the QR code is rebuilt.
  useRealtime(`reservation-${id}`, ["reservations", "tickets"], refresh);

  const usable = data && ["reserved", "issued"].includes(data.status);
  useEffect(() => {
    if (!usable) return;
    let live = true;
    supabase.rpc("reservation_qr", { p_reservation_id: id }).then(({ data: t }) => {
      if (live) setToken((t as string) ?? null);
    });
    return () => {
      live = false;
    };
  }, [usable, id, data?.updated_at, data?.total_centavos]);
  const qr = usable ? token : null;

  const cancel = () =>
    confirm.ask({
      title: "Cancel this reservation?",
      message: "The seats go back on sale.",
      yes: "Cancel reservation",
      no: "Keep it",
      onYes: async () => {
        setBusy(true);
        setFailed(null);
        const { error: e } = await supabase.rpc("cancel_reservation", { p_reservation_id: id });
        setBusy(false);
        if (e) setFailed(errorText(e));
        else void refresh();
      },
    });

  if (loading && !data) return <Loading />;
  if (!data) return <Screen><Notice tone="danger">{error ?? "Reservation not found."}</Notice></Screen>;
  const tickets = (data.tickets ?? []).filter((t) => t.status !== "cancelled" || data.status === "cancelled");
  const allBoarded = tickets.length > 0 && tickets.every((t) => t.status === "boarded");

  return (
    <Screen refreshing={loading} onRefresh={refresh}>
      {data.trip?.status === "cancelled" ? (
        <Notice tone="danger">
          This trip was cancelled by the ferry company. Contact {data.company?.name ?? "the ferry company"}
          {data.company?.contact_phone ? ` at ${data.company.contact_phone}` : ""} about next steps or any payment already made.
        </Notice>
      ) : null}

      {data.trip ? (
        <View style={{ backgroundColor: c.card, borderRadius: 20, borderWidth: 1, borderColor: c.border, padding: 14, gap: 14 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 2 }}>
            <T bold size={17}>Boarding pass</T>
            <Status status={data.status} />
          </View>
          {data.refunded_at ? <Notice tone="success">Refunded. The booth recorded that your money was given back.</Notice> : null}
          {data.refund_due_at && !data.refunded_at ? <Notice>Refund due: {formatPeso(data.total_centavos)}. Claim it at the booth of the ferry company.</Notice> : null}
          {delayNote(data.trip) ? <Notice>{delayNote(data.trip)}. The time on your pass is the new one.</Notice> : null}
          <TicketCard
            tone="primary"
            from={data.trip.route?.origin?.name}
            to={data.trip.route?.destination?.name}
            departsAt={data.trip.departs_at}
            durationMin={data.trip.route?.duration_min}
            details={[
              { label: "Date", value: formatManila(data.trip.departs_at, "date").replace(/,\s*\d{4}$/, "") },
              { label: "Class", value: [...new Set(tickets.map((t) => t.class?.name).filter(Boolean))].join(", ") || "—" },
              { label: "Passengers", value: String(tickets.length) },
            ]}
          />
          {/* The QR stays black on white with its quiet zone, at full size: 10-passenger codes are dense. */}
          {qr && !allBoarded && data.trip.status !== "cancelled" ? (
            <>
              <Perforation />
              <View style={{ marginHorizontal: -14, marginTop: -14, paddingVertical: 14, paddingHorizontal: 14, gap: 12, backgroundColor: c.sand }}>
              <T size={13} muted style={{ textAlign: "center" }}>Reservation code <T size={13} bold>{data.id.slice(0, 8).toUpperCase()}</T></T>
              <View accessible accessibilityLabel="Reservation QR code" style={{ alignSelf: "center", backgroundColor: "#ffffff", padding: 8, borderRadius: 16, borderWidth: 1, borderColor: c.sandEdge }}>
                <QRCode value={qr} size={Math.min(width - 92, 340)} ecl="L" quietZone={10} />
              </View>
              <T size={13} muted style={{ textAlign: "center", paddingHorizontal: 12 }}>
                {data.status === "reserved"
                  ? "Show this at the booth to pay and check in. Turn your screen brightness up."
                  : "Paid. Show it again at the gangway to board."}
              </T>
              </View>
            </>
          ) : null}
          {data.trip.status !== "scheduled" ? <View style={{ alignSelf: "center" }}><Status status={data.trip.status} /></View> : null}
          <T muted size={13} style={{ textAlign: "center" }}>{data.trip.vessel?.name}, {data.company?.name}{data.company?.contact_phone ? `, ${data.company.contact_phone}` : ""}</T>
          {data.branches.map((b) => (
            <T key={b.name} muted size={13} style={{ textAlign: "center" }}>
              {b.name}: {[b.address, b.municipality, b.province].filter(Boolean).join(", ")}{b.phone ? `, ${b.phone}` : ""}
            </T>
          ))}
        </View>
      ) : null}

      {data.status === "reserved" && data.expires_at && data.trip?.status !== "cancelled" ? (
        <Notice>Pay at the booth before {formatManila(data.expires_at, "time")} on {formatManila(data.expires_at, "date")}, or the reservation expires.</Notice>
      ) : null}
      {allBoarded ? <Notice tone="success">Everyone is on board. Have a good trip!</Notice> : null}

      <Card style={{ borderRadius: 16 }}>
        <T bold size={16}>Passengers</T>
        {tickets.map((t) => (
          <View key={t.id} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <T>{t.full_name}</T>
              <T muted size={13}>{t.class?.name}, {t.discount?.name}, age {t.age}{t.free_with_vehicle ? ", Free with vehicle" : ""}</T>
            </View>
            <View style={{ alignItems: "flex-end", gap: 2 }}>
              <T>{formatPeso(t.fare_centavos)}</T>
              <Status status={t.status} />
            </View>
          </View>
        ))}
        {(data.reservation_services ?? []).map((s, i) => (
          <View key={i} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <View style={{ flex: 1 }}>
              <T>{s.name}{s.quantity > 1 ? ` × ${s.quantity}` : ""}{s.plate_number ? `, ${s.plate_number}` : ""}</T>
              {s.driver_ticket_id ? <T muted size={13}>Driver: {data.tickets?.find((t) => t.id === s.driver_ticket_id)?.full_name}</T> : null}
            </View>
            <T>{formatPeso(s.price_centavos * s.quantity)}</T>
          </View>
        ))}
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
          <T bold>Total</T>
          <T bold>{formatPeso(data.total_centavos)}</T>
        </View>
      </Card>

      {failed ? <Notice tone="danger">{failed}</Notice> : null}
      {data.status === "reserved" ? <Button title="Cancel reservation" variant="danger" onPress={cancel} busy={busy} /> : null}
      {confirm.sheet}
      {data.status === "completed" && data.trip ? (
        <Button title="Book again" onPress={() => router.push({ pathname: "/", params: { route: data.trip!.route_id, from: data.id } })} />
      ) : null}
    </Screen>
  );
}
