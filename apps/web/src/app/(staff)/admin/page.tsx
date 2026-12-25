import { formatManila, formatPeso, manilaDate, manilaDayRange, type Database } from "@barkode/shared";
import { Disclosure } from "@/components/disclosure";
import { Card, Empty, PageHeader, Stat, StatusBadge } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DailyRevenueChart, SingleBarChart, VizStyle } from "./charts";

export const metadata = { title: "Analytics · barKode" };

const DAYS = 30;

function TripRows({ trips }: { trips: Database["public"]["Views"]["analytics_trips"]["Row"][] }) {
  return (
    <ul className="divide-y divide-line">
      {trips.map((t) => {
        const load = t.capacity ? Math.round(((t.paid_passengers ?? 0) / t.capacity) * 100) : null;
        return (
          <li key={t.trip_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 first:pt-0">
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-sm font-medium text-ink">{t.route_name}</p>
              <p className="tnum text-xs text-muted">{formatManila(t.departs_at!)}, {t.vessel_name}</p>
            </div>
            <p className="tnum text-sm text-ink-2">
              {t.paid_passengers} paid, {t.boarded_passengers} boarded{load === null ? "" : `, ${load}% of ${t.capacity}`}
            </p>
            <p className="tnum ml-auto w-24 text-right text-sm font-medium text-ink">{formatPeso(t.fare_revenue ?? 0)}</p>
            <div className="w-24 text-right"><StatusBadge status={t.trip_status!} /></div>
          </li>
        );
      })}
    </ul>
  );
}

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

  // A cancelled sailing carried nobody.
  const sailed = (trips ?? []).filter((t) => t.capacity && t.capacity > 0 && t.trip_status !== "cancelled");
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

  const busy = (trips ?? []).filter((t) => t.trip_status !== "cancelled" && (t.paid_passengers ?? 0) + (t.reserved_passengers ?? 0) > 0).slice(0, 50);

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
        {tiles.map((t) => <Stat key={t.label} label={t.label} value={t.value} />)}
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
      <Card title="Trips with passengers" description="Load is paid passengers out of all seats" className="mt-6">
        {!busy.length ? <Empty>No trips with passengers in this period.</Empty> : (
          <>
            <TripRows trips={busy.slice(0, 8)} />
            {busy.length > 8 && (
              <Disclosure label={`Show ${busy.length - 8} more`} icon="more" className="mt-3">
                <TripRows trips={busy.slice(8)} />
              </Disclosure>
            )}
          </>
        )}
      </Card>
    </>
  );
}
