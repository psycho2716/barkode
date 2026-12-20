import { formatManila, formatPeso, manilaDate, manilaDayRange } from "@barkode/shared";
import { Card, Empty, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DailyRevenueChart, SingleBarChart, VizStyle } from "./charts";

export const metadata = { title: "Analytics · barKode" };

const DAYS = 30;

export default async function AnalyticsPage() {
  await requireAdmin();
  const today = manilaDate(new Date());
  const end = manilaDayRange(today).to;
  const start = new Date(new Date(end).getTime() - DAYS * 86_400_000);
  const startDate = manilaDate(start);
  const supabase = await createClient();
  const [{ data: trips }, { data: daily }, { data: discounts }] = await Promise.all([
    supabase.from("analytics_trips").select("*").gte("trip_date", startDate).lte("trip_date", today).order("departs_at", { ascending: false }),
    supabase.from("analytics_daily").select("*").gte("trip_date", startDate).lte("trip_date", today),
    supabase.from("analytics_discounts").select("*").gte("trip_date", startDate).lte("trip_date", today),
  ]);

  const sailed = (trips ?? []).filter((t) => t.capacity && t.capacity > 0);
  const passengers = sailed.reduce((n, t) => n + (t.paid_passengers ?? 0), 0);
  const revenue = (daily ?? []).reduce((n, d) => n + (d.revenue ?? 0), 0);
  const appPassengers = (daily ?? []).filter((d) => d.source === "app").reduce((n, d) => n + (d.passengers ?? 0), 0);
  const allPassengers = (daily ?? []).reduce((n, d) => n + (d.passengers ?? 0), 0);
  const withPax = sailed.filter((t) => (t.paid_passengers ?? 0) > 0);
  const loadFactor = withPax.length
    ? withPax.reduce((n, t) => n + (t.paid_passengers ?? 0) / (t.capacity ?? 1), 0) / withPax.length
    : null;

  const dayKeys = Array.from({ length: DAYS }, (_, i) => manilaDate(new Date(start.getTime() + i * 86_400_000 + 3_600_000)));
  const dailyRows = dayKeys.map((day) => ({
    day: formatManila(`${day}T04:00:00Z`, "weekday"),
    app: (daily ?? []).filter((d) => d.trip_date === day && d.source === "app").reduce((n, d) => n + (d.revenue ?? 0), 0),
    walk_in: (daily ?? []).filter((d) => d.trip_date === day && d.source === "walk_in").reduce((n, d) => n + (d.revenue ?? 0), 0),
  }));
  const byRoute = new Map<string, number>();
  for (const t of sailed) byRoute.set(t.route_name ?? "?", (byRoute.get(t.route_name ?? "?") ?? 0) + (t.paid_passengers ?? 0));
  const routeRows = [...byRoute.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  const byDiscount = new Map<string, number>();
  for (const d of discounts ?? []) byDiscount.set(d.discount_name ?? "?", (byDiscount.get(d.discount_name ?? "?") ?? 0) + (d.tickets ?? 0));
  const discountRows = [...byDiscount.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

  const tiles = [
    { label: "Passengers carried", value: passengers.toLocaleString("en-PH") },
    { label: "Revenue (fares + services)", value: formatPeso(revenue) },
    { label: "Average load factor", value: loadFactor === null ? "—" : `${Math.round(loadFactor * 100)}%` },
    { label: "Booked in the app", value: allPassengers ? `${Math.round((appPassengers / allPassengers) * 100)}%` : "—" },
  ];

  return (
    <>
      <VizStyle />
      <PageHeader title="Analytics" description={`Last ${DAYS} days, ${formatManila(start, "date")} to ${formatManila(new Date(), "date")}. Paid tickets only.`} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-500">{t.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{t.value}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-2">
        <Card title="Daily revenue" description="App reservations and walk-ins, by trip date" className="lg:col-span-2">
          {revenue === 0 ? <Empty>No paid tickets yet in this period. Revenue appears here as the booth issues tickets.</Empty> : <DailyRevenueChart data={dailyRows} />}
        </Card>
        <Card title="Passengers per route">
          {routeRows.length && passengers ? <SingleBarChart data={routeRows} valueLabel="Passengers" /> : <Empty>No passengers yet.</Empty>}
        </Card>
        <Card title="Discount mix" description="Tickets sold per fare type">
          {discountRows.length ? <SingleBarChart data={discountRows} valueLabel="Tickets" /> : <Empty>No tickets sold yet.</Empty>}
        </Card>
      </div>
      <Card title="Trips" description="Load factor = paid passengers ÷ seats" className="mt-6">
        <Table>
          <thead>
            <tr><Th>Departure</Th><Th>Route</Th><Th>Vessel</Th><Th className="text-right">Paid</Th><Th className="text-right">Boarded</Th><Th className="text-right">Seats</Th><Th className="text-right">Load</Th><Th className="text-right">Fare revenue</Th><Th>Status</Th></tr>
          </thead>
          <tbody>
            {(trips ?? []).filter((t) => (t.paid_passengers ?? 0) + (t.reserved_passengers ?? 0) > 0).slice(0, 50).map((t) => (
              <tr key={t.trip_id}>
                <Td>{formatManila(t.departs_at!)}</Td>
                <Td>{t.route_name}</Td>
                <Td>{t.vessel_name}</Td>
                <Td className="text-right tabular-nums">{t.paid_passengers}</Td>
                <Td className="text-right tabular-nums">{t.boarded_passengers}</Td>
                <Td className="text-right tabular-nums">{t.capacity}</Td>
                <Td className="text-right tabular-nums">{t.capacity ? `${Math.round(((t.paid_passengers ?? 0) / t.capacity) * 100)}%` : "—"}</Td>
                <Td className="text-right tabular-nums">{formatPeso(t.fare_revenue ?? 0)}</Td>
                <Td><StatusBadge status={t.trip_status!} /></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
