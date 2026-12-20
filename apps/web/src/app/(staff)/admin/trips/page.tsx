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

  const byDay = new Map<string, NonNullable<typeof trips>>();
  for (const t of trips ?? []) {
    const key = formatManila(t.departs_at, "weekday");
    byDay.set(key, [...(byDay.get(key) ?? []), t]);
  }
  const days = [...byDay.entries()];

  return (
    <>
      <PageHeader title="Ferry schedules" description="Trips for the 7 days from the chosen date, in Philippine time." />
      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 2xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="2xl:order-2">
        <Card title="Schedule trips" description="Repeat to add the same departure on following days.">
          <ActionForm action={createTrips} className="sm:grid sm:grid-cols-2 sm:items-end lg:grid-cols-3 2xl:flex 2xl:items-stretch">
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
                  <Th>Time</Th>
                  <Th>Route</Th>
                  <Th>Vessel</Th>
                  <Th className="text-right">Seats left</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              {days.map(([day, list]) => (
                <tbody key={day}>
                  <tr>
                    <th colSpan={6} scope="rowgroup" className="border-b border-line bg-canvas px-4 py-2 text-left text-xs font-semibold text-ink">
                      {day} <span className="font-normal text-muted">· {list.length} trip{list.length === 1 ? "" : "s"}</span>
                    </th>
                  </tr>
                {list.map((t) => {
                  const s = seatTotals.get(t.id);
                  return (
                    <tr key={t.id}>
                      <Td className="tnum font-medium whitespace-nowrap">{formatManila(t.departs_at, "time")}</Td>
                      <Td className="whitespace-nowrap">
                        {t.route?.origin?.name} → {t.route?.destination?.name}
                      </Td>
                      <Td className="whitespace-nowrap text-ink-2">{t.vessel?.name}</Td>
                      <Td className="tnum text-right whitespace-nowrap">{s ? <>{s.left}<span className="text-muted"> / {s.capacity}</span></> : "—"}</Td>
                      <Td>
                        <StatusBadge status={t.status} />
                      </Td>
                      <Td className="text-right">
                        <div className="flex justify-end gap-1 whitespace-nowrap">
                          <a href={`/manifests/${t.id}`} className="rounded-md px-2 py-1 text-sm font-medium text-brand-ink underline-offset-4 hover:underline">
                            Manifest
                          </a>
                          {t.status === "scheduled" && (
                            <form action={setTripStatus.bind(null, t.id, "cancelled")}>
                              <ConfirmButton variant="ghost" className="min-h-0 px-2 py-1 text-bad hover:text-bad" confirmLabel="Confirm cancel?">Cancel</ConfirmButton>
                            </form>
                          )}
                          {t.status === "cancelled" && (
                            <form action={setTripStatus.bind(null, t.id, "scheduled")}>
                              <Button variant="ghost" className="min-h-0 px-2 py-1">Restore</Button>
                            </form>
                          )}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
                </tbody>
              ))}
            </Table>
          )}
        </Card>

      </div>
    </>
  );
}
