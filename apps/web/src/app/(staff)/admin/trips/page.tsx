import { formatManila, manilaDate, manilaDayRange } from "@barkode/shared";
import { ActionForm } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { Button, Card, Empty, Field, Input, PageHeader, Select, StatusBadge, Table, Td, Th } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createTrips, setTripStatus } from "../actions";

export const metadata = { title: "Schedules · barKode" };

export default async function TripsPage({ searchParams }: PageProps<"/admin/trips">) {
  const { companyId } = await requireAdmin();
  const { date: dateParam } = await searchParams;
  const date = typeof dateParam === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : manilaDate(new Date());
  const from = manilaDayRange(date).from;
  const to = new Date(new Date(from).getTime() + 7 * 86_400_000).toISOString();
  const supabase = await createClient();
  const [{ data: trips }, { data: routes }, { data: vessels }, { data: seats }] = await Promise.all([
    supabase
      .from("trips")
      .select("id, departs_at, status, route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)), vessel:vessels(name)")
      .eq("company_id", companyId)
      .gte("departs_at", from)
      .lt("departs_at", to)
      .order("departs_at"),
    supabase
      .from("routes")
      .select("id, active, origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)")
      .eq("company_id", companyId)
      .eq("active", true),
    supabase.from("vessels").select("id, name").eq("company_id", companyId).eq("active", true).order("name"),
    supabase.from("trip_availability").select("trip_id, capacity, seats_left").gte("departs_at", from).lt("departs_at", to),
  ]);
  const seatTotals = new Map<string, { capacity: number; left: number }>();
  for (const s of seats ?? []) {
    const t = seatTotals.get(s.trip_id!) ?? { capacity: 0, left: 0 };
    t.capacity += s.capacity ?? 0;
    t.left += s.seats_left ?? 0;
    seatTotals.set(s.trip_id!, t);
  }

  return (
    <>
      <PageHeader title="Ferry schedules" description="Trips for the 7 days from the chosen date, in Philippine time." />
      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-[1fr_320px]">
        <Card
          title={`From ${formatManila(from, "date")}`}
          actions={
            <form className="flex gap-2">
              <Input type="date" name="date" defaultValue={date} className="w-auto" aria-label="Show trips from" />
              <Button variant="secondary">Show</Button>
            </form>
          }
        >
          {!trips?.length ? (
            <Empty>No trips in this week. Schedule some with the form.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Departure</Th>
                  <Th>Route</Th>
                  <Th>Vessel</Th>
                  <Th>Seats left</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {trips.map((t) => {
                  const s = seatTotals.get(t.id);
                  return (
                    <tr key={t.id}>
                      <Td>{formatManila(t.departs_at)}</Td>
                      <Td>
                        {t.route?.origin?.name} → {t.route?.destination?.name}
                      </Td>
                      <Td>{t.vessel?.name}</Td>
                      <Td>{s ? `${s.left} / ${s.capacity}` : "—"}</Td>
                      <Td>
                        <StatusBadge status={t.status} />
                      </Td>
                      <Td className="text-right">
                        <div className="flex justify-end gap-1">
                          <a href={`/manifests/${t.id}`} className="rounded-md px-2 py-1 text-sm text-sea-700 hover:underline">
                            Manifest
                          </a>
                          {t.status === "scheduled" && (
                            <form action={setTripStatus.bind(null, t.id, "cancelled")}>
                              <ConfirmButton variant="ghost" className="px-2 py-1 text-red-700" confirmLabel="Confirm cancel?">Cancel trip</ConfirmButton>
                            </form>
                          )}
                          {t.status === "cancelled" && (
                            <form action={setTripStatus.bind(null, t.id, "scheduled")}>
                              <Button variant="ghost" className="px-2 py-1">Restore</Button>
                            </form>
                          )}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
        <Card title="Schedule trips" description="Repeat to add the same departure on following days.">
          <ActionForm action={createTrips}>
            <Field label="Route">
              <Select name="route_id" required>
                {routes?.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.origin?.name} → {r.destination?.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Vessel">
              <Select name="vessel_id" required>
                {vessels?.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date">
                <Input type="date" name="date" defaultValue={date} required />
              </Field>
              <Field label="Departs (PHT)">
                <Input type="time" name="time" defaultValue="06:00" required />
              </Field>
            </div>
            <Field label="Repeat for (days)">
              <Input type="number" name="repeat_days" min={1} max={90} defaultValue={1} />
            </Field>
            <Button type="submit">Add to schedule</Button>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
