import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { formatManila, manilaDate, manilaDayRange } from "@barkode/shared";
import { LoadLine } from "@/components/load-line";
import { Button, Card, cn, Empty, focusRing, Input, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Manifests · barKode" };

export default async function ManifestsPage({ searchParams }: PageProps<"/manifests">) {
  await requireStaff();
  const { date: d } = await searchParams;
  const date = typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : manilaDate(new Date());
  const { from, to } = manilaDayRange(date);
  const supabase = await createClient();
  const { data: trips } = await supabase
    .from("analytics_trips")
    .select("trip_id, departs_at, route_name, vessel_name, capacity, paid_passengers, reserved_passengers, boarded_passengers, trip_status")
    .gte("departs_at", from)
    .lt("departs_at", to)
    .order("departs_at");
  // The view counts no-shows with the paid, the seat counts don't: so gauges only before departure.
  const gauge = (t: NonNullable<typeof trips>[number]) => (t.trip_status === "scheduled" || t.trip_status === "boarding") && t.capacity! > 0;
  return (
    <>
      <PageHeader title="Trip manifests" description="Every reserved, issued and boarded passenger per trip, from QR scans, app reservations and walk-ins." />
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
          <ul className="-mx-4 -my-4 divide-y divide-line sm:hidden">
            {trips.map((t) => (
              <li key={t.trip_id}>
                <Link href={`/manifests/${t.trip_id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-surface-2">
                  <span className="min-w-0">
                    <span className="block font-display text-2xl leading-none text-ink">{formatManila(t.departs_at!, "time")}</span>
                    <span className="mt-0.5 block font-medium text-ink">{t.route_name}</span>
                    <span className="block text-sm text-muted">{t.vessel_name}</span>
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
          <div className="hidden sm:block">
          <Table>
            <thead>
              <tr><Th>Departure</Th><Th>Route</Th><Th>Vessel</Th><Th className="text-right">Reserved</Th><Th className="text-right">Issued</Th><Th className="text-right">Boarded</Th><Th className="text-right">Seats</Th><Th>Status</Th><Th /></tr>
            </thead>
            <tbody>
              {trips.map((t) => (
                <tr key={t.trip_id}>
                  <Td className="tnum font-medium whitespace-nowrap">{formatManila(t.departs_at!, "time")}</Td>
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
