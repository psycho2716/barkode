import Link from "next/link";
import { formatManila, manilaDate, manilaDayRange } from "@barkode/shared";
import { Button, Card, Empty, Input, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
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
  return (
    <>
      <PageHeader title="Trip manifests" description="Every reserved, issued and boarded passenger per trip, from QR scans, app reservations and walk-ins." />
      <Card
        title={formatManila(from, "date")}
        actions={
          <form className="flex gap-2">
            <Input type="date" name="date" defaultValue={date} className="w-auto" aria-label="Manifest date" />
            <Button variant="secondary">Show</Button>
          </form>
        }
      >
        {!trips?.length ? (
          <Empty>No trips on this day.</Empty>
        ) : (
          <Table>
            <thead>
              <tr><Th>Departure</Th><Th>Route</Th><Th>Vessel</Th><Th className="text-right">Reserved</Th><Th className="text-right">Issued</Th><Th className="text-right">Boarded</Th><Th className="text-right">Seats</Th><Th>Status</Th><Th /></tr>
            </thead>
            <tbody>
              {trips.map((t) => (
                <tr key={t.trip_id}>
                  <Td>{formatManila(t.departs_at!, "time")}</Td>
                  <Td>{t.route_name}</Td>
                  <Td>{t.vessel_name}</Td>
                  <Td className="text-right tabular-nums">{t.reserved_passengers}</Td>
                  <Td className="text-right tabular-nums">{t.paid_passengers}</Td>
                  <Td className="text-right tabular-nums">{t.boarded_passengers}</Td>
                  <Td className="text-right tabular-nums">{t.capacity}</Td>
                  <Td><StatusBadge status={t.trip_status!} /></Td>
                  <Td className="text-right"><Link className="text-sea-700 hover:underline" href={`/manifests/${t.trip_id}`}>Open</Link></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
