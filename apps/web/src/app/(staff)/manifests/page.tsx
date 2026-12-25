import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { formatManila, formatPeso, manilaDate, manilaDayRange } from "@barkode/shared";
import { LoadLine } from "@/components/load-line";
import { RefundButton } from "@/components/refund-button";
import { SailingControls } from "@/components/sailing-controls";
import { Button, Card, cn, Empty, focusRing, Input, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SailingNotes } from "@/components/sailing-notes";

export const metadata = { title: "Manifests · barKode" };

export default async function ManifestsPage({ searchParams }: PageProps<"/manifests">) {
  const { companyId } = await requireStaff();
  const { date: d } = await searchParams;
  const date = typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : manilaDate(new Date());
  const { from, to } = manilaDayRange(date);
  const supabase = await createClient();
  const { data: trips } = await supabase
    .from("analytics_trips")
    .select("trip_id, departs_at, route_name, vessel_name, capacity, paid_passengers, reserved_passengers, boarded_passengers, trip_status, original_departs_at, departed_at, arrived_at")
    .gte("departs_at", from)
    .lt("departs_at", to)
    .order("departs_at");
  // What staff may need to update now, whatever day is being browsed.
  const now = new Date().getTime();
  const { data: atPier } = await supabase
    .from("trips")
    .select("id, departs_at, status, original_departs_at, departed_at, arrived_at, vessel:vessels(name), route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)), tickets(status)")
    .eq("company_id", companyId)
    .in("status", ["scheduled", "boarding", "departed"])
    .gte("departs_at", new Date(now - 36 * 3600_000).toISOString())
    // Delayed sailings stay listed however far they moved, so a wrong new time can be put right here.
    .or(`departs_at.lte.${new Date(now + 3 * 3600_000).toISOString()},original_departs_at.not.is.null`)
    .order("departs_at");
  // Every refund still owed, whatever its sailing date.
  const { data: owed } = await supabase
    .from("reservations")
    .select("id, total_centavos, trip:trips(departs_at, route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name))), tickets(full_name, contact_number, status)")
    .eq("company_id", companyId)
    .not("refund_due_at", "is", null)
    .is("refunded_at", null)
    .order("refund_due_at");
  const times = (t: NonNullable<typeof trips>[number]) => ({ status: t.trip_status!, departs_at: t.departs_at!, original_departs_at: t.original_departs_at, departed_at: t.departed_at, arrived_at: t.arrived_at });
  // The view counts no-shows with the paid, the seat counts don't: so gauges only before departure.
  const gauge = (t: NonNullable<typeof trips>[number]) => (t.trip_status === "scheduled" || t.trip_status === "boarding") && t.capacity! > 0;
  return (
    <>
      <PageHeader title="Trip manifests" description="Every reserved, issued and boarded passenger per trip, from QR scans, app reservations and walk-ins." />
      {!!owed?.length && (
        <Card title="Refunds to give" description="Paid bookings on cancelled sailings. Hand the money back, then mark it here." className="mb-4">
          <ul className="-my-4 divide-y divide-line">
            {owed.map((r) => {
              const riders = r.tickets.filter((k) => k.status !== "cancelled");
              const mobile = riders.find((k) => k.contact_number)?.contact_number;
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-medium break-words text-ink">{riders.map((k) => k.full_name).join(", ")}</p>
                    <p className="text-sm text-muted">
                      {r.trip?.route?.origin?.name} → {r.trip?.route?.destination?.name}, {formatManila(r.trip!.departs_at)}
                    </p>
                    <p className="text-sm text-muted">Code <span className="font-mono">{r.id.slice(0, 8).toUpperCase()}</span>{mobile ? `, ${mobile}` : ""}</p>
                  </div>
                  <p className="rounded-xl border-l-2 border-dashed border-sand-edge bg-sand px-3 py-1 font-display text-2xl leading-none text-ink">{formatPeso(r.total_centavos)}</p>
                  <RefundButton reservationId={r.id} amount={formatPeso(r.total_centavos)} />
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {!!atPier?.length && (
        <Card title="At the pier now" description="Say when a sailing is delayed, has left or has arrived." className="mb-4">
          <ul className="-my-4 divide-y divide-line">
            {atPier.map((t) => {
              const route = `${t.route?.origin?.name} → ${t.route?.destination?.name}`;
              const time = formatManila(t.departs_at, "time");
              return (
                <li key={t.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3">
                  <p className="w-24 shrink-0 font-display text-2xl leading-none whitespace-nowrap text-ink">
                    {time}
                    {manilaDate(new Date(t.departs_at)) !== manilaDate(new Date(now)) && <span className="block font-sans text-xs text-muted">{formatManila(t.departs_at, "date")}</span>}
                  </p>
                  <div className="min-w-0 flex-1 basis-48">
                    <Link href={`/manifests/${t.id}`} className={cn("font-medium text-ink underline-offset-4 hover:underline", focusRing)}>{route}</Link>
                    <p className="text-sm text-muted">{t.vessel?.name}</p>
                    <SailingNotes trip={t} now={now} />
                  </div>
                  <StatusBadge status={t.status} />
                  <SailingControls tripId={t.id} name={`the ${time} ${route} sailing`} status={t.status} departsAt={t.departs_at} overdue={new Date(t.departs_at).getTime() <= now} notBoarded={t.tickets.filter((k) => k.status === "issued").length} />
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <Card
        title={formatManila(from, "date")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="Change day" className="flex gap-1">
              {([["Previous day", -1, ChevronLeft], ["Next day", 1, ChevronRight]] as const).map(([label, step, Icon]) => (
                <Link key={label} href={`?date=${manilaDate(new Date(new Date(from).getTime() + step * 86_400_000 + 3_600_000))}`} aria-label={label} className={cn("inline-flex size-11 items-center justify-center rounded-full border border-line text-ink-2 hover:bg-surface-2 sm:size-10", focusRing)}>
                  <Icon aria-hidden className="size-4" />
                </Link>
              ))}
            </nav>
            <form className="flex gap-2">
              <Input type="date" name="date" defaultValue={date} className="w-auto" aria-label="Manifest date" />
              <Button variant="secondary">Show</Button>
            </form>
          </div>
        }
      >
        {!trips?.length ? (
          <Empty>No trips on this day.</Empty>
        ) : (
          <>
          <ul className="-mx-4 -my-4 divide-y divide-line xl:hidden">
            {trips.map((t) => (
              <li key={t.trip_id}>
                <Link href={`/manifests/${t.trip_id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-surface-2">
                  <span className="min-w-0">
                    <span className="block font-display text-2xl leading-none text-ink">{formatManila(t.departs_at!, "time")}</span>
                    <span className="mt-0.5 block font-medium text-ink">{t.route_name}</span>
                    <span className="block text-sm text-muted">{t.vessel_name}</span>
                    <SailingNotes trip={times(t)} now={now} />
                    <span className="tnum mt-1 block text-xs text-ink-2">
                      {t.reserved_passengers} reserved, {t.paid_passengers} issued, {t.boarded_passengers} boarded of {t.capacity} seats
                    </span>
                    {gauge(t) && <LoadLine taken={t.reserved_passengers! + t.paid_passengers!} capacity={t.capacity!} className="mt-1.5 w-full max-w-56" />}
                  </span>
                  <StatusBadge status={t.trip_status!} />
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden xl:block">
          <Table>
            <thead>
              <tr><Th>Departure</Th><Th>Route</Th><Th>Vessel</Th><Th className="text-right">Reserved</Th><Th className="text-right">Issued</Th><Th className="text-right">Boarded</Th><Th className="text-right">Seats</Th><Th>Status</Th><Th /></tr>
            </thead>
            <tbody>
              {trips.map((t) => (
                <tr key={t.trip_id}>
                  <Td className="tnum max-w-44 font-medium">
                    <span className="whitespace-nowrap">{formatManila(t.departs_at!, "time")}</span>
                    <SailingNotes trip={times(t)} now={now} />
                  </Td>
                  <Td>{t.route_name}</Td>
                  <Td>{t.vessel_name}</Td>
                  <Td className="text-right tnum">{t.reserved_passengers}</Td>
                  <Td className="text-right tnum">{t.paid_passengers}</Td>
                  <Td className="text-right tnum">{t.boarded_passengers}</Td>
                  <Td className="text-right tnum">
                    {t.capacity}
                    {gauge(t) && <LoadLine taken={t.reserved_passengers! + t.paid_passengers!} capacity={t.capacity!} className="mt-1 ml-auto w-24" />}
                  </Td>
                  <Td><StatusBadge status={t.trip_status!} /></Td>
                  <Td className="text-right"><Link className="font-medium text-brand-ink underline-offset-4 hover:underline" href={`/manifests/${t.trip_id}`}>Open<span className="sr-only"> manifest for {formatManila(t.departs_at!, "time")} {t.route_name}</span></Link></Td>
                </tr>
              ))}
            </tbody>
          </Table>
          </div>
          </>
        )}
      </Card>
    </>
  );
}
