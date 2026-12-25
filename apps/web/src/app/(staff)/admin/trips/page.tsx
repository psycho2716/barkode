import Link from "next/link";
import { formatManila, manilaDate, manilaDayRange } from "@barkode/shared";
import { ActionForm } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { DeleteButton } from "@/components/delete-button";
import { Disclosure } from "@/components/disclosure";
import { LoadLine } from "@/components/load-line";
import { Button, cn, Empty, Field, focusRing, Input, PageHeader, Select, StatusBadge } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createTrips, setTripStatus } from "../actions";
import { deleteTrip } from "../delete-actions";

export const metadata = { title: "Schedules · barKode" };

const DAY = 86_400_000;
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export default async function TripsPage({ searchParams }: PageProps<"/admin/trips">) {
  const { companyId } = await requireAdmin();
  const params = await searchParams;
  const start = isDate(params.date) ? params.date : manilaDate(new Date());
  const from = manilaDayRange(start).from;
  const week = Array.from({ length: 7 }, (_, i) => manilaDate(new Date(new Date(from).getTime() + i * DAY + 3_600_000)));
  const day = isDate(params.day) && week.includes(params.day) ? params.day : start;
  const to = new Date(new Date(from).getTime() + 7 * DAY).toISOString();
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
  const count = (d: string) => (trips ?? []).filter((t) => manilaDate(new Date(t.departs_at)) === d).length;
  const shown = (trips ?? []).filter((t) => manilaDate(new Date(t.departs_at)) === day);
  const noon = (d: string) => `${d}T04:00:00Z`;

  return (
    <>
      <PageHeader title="Ferry schedules" description="One week at a time, in Philippine time." />

      <Disclosure label="Add trips" panelClassName="rounded-2xl border border-line bg-surface">
        <section className="p-4">
          <h2 className="text-[15px] font-semibold text-ink">Schedule trips</h2>
          <p className="mb-4 text-sm text-muted">Repeat to add the same departure on following days.</p>
          <ActionForm action={createTrips} className="lg:grid lg:grid-cols-[2fr_2fr_1fr_1fr_1fr_auto] lg:items-end">
            <Field label="Route">
              <Select name="route_id" required>
                {routes?.map((r) => (
                  <option key={r.id} value={r.id}>{r.origin?.name} → {r.destination?.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Vessel">
              <Select name="vessel_id" required>
                {vessels?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </Select>
            </Field>
            <Field label="Date"><Input type="date" name="date" defaultValue={day} required /></Field>
            <Field label="Departs (PHT)"><Input type="time" name="time" defaultValue="06:00" required /></Field>
            <Field label="Repeat for (days)"><Input type="number" name="repeat_days" min={1} max={90} defaultValue={1} /></Field>
            <Button type="submit">Add to schedule</Button>
          </ActionForm>
        </section>
      </Disclosure>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink">Week of {formatManila(from, "date")}</h2>
        <form className="flex gap-2">
          <Input type="date" name="date" defaultValue={start} className="w-auto" aria-label="Show trips from" />
          <Button variant="secondary">Show</Button>
        </form>
      </div>
      <nav aria-label="Days" className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7">
        {week.map((d) => {
          const on = d === day;
          return (
            <Link
              key={d}
              href={`?date=${start}&day=${d}`}
              scroll={false}
              aria-current={on ? "date" : undefined}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center rounded-xl border px-1 text-center",
                focusRing,
                on ? "border-brand bg-brand text-on-brand" : "border-line bg-surface text-ink-2 hover:border-line-strong",
              )}
            >
              <span className="text-sm font-semibold">{formatManila(noon(d), "weekday").split(", ")[0]}</span>
              <span className="text-xs">{formatManila(noon(d), "weekday").split(", ")[1]}</span>
              <span className="text-xs">{count(d)} trip{count(d) === 1 ? "" : "s"}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-3">
        {!shown.length ? (
          <Empty>No trips on {formatManila(noon(day), "weekday")}. Use “Add trips” to schedule one.</Empty>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {shown.map((t) => {
              const s = seatTotals.get(t.id);
              const route = `${t.route?.origin?.name} → ${t.route?.destination?.name}`;
              const time = formatManila(t.departs_at, "time");
              return (
                <li key={t.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 px-4 py-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-4">
                  <p className="w-24 shrink-0 whitespace-nowrap font-display text-2xl leading-none text-ink">{time}</p>
                  <div className="min-w-0 sm:flex-1 sm:basis-48">
                    <p className="text-sm font-medium text-ink">{route}</p>
                    <p className="text-sm text-muted">{t.vessel?.name}{s ? <span className="tnum">, {s.left} of {s.capacity} seats left</span> : null}</p>
                    {s && s.capacity > 0 && t.status !== "cancelled" && <LoadLine taken={s.capacity - s.left} capacity={s.capacity} className="mt-1.5 w-full max-w-56" />}
                  </div>
                  <StatusBadge status={t.status} />
                  <div className="col-span-3 flex flex-wrap items-center justify-end gap-1 sm:ml-auto has-[[role=group]]:w-full">
                    <Link href={`/manifests/${t.id}`} className={cn("inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-brand-ink underline-offset-4 hover:underline sm:min-h-9", focusRing)}>
                      Manifest<span className="sr-only"> for {time} {route}</span>
                    </Link>
                    {t.status === "scheduled" && (
                      <form action={setTripStatus.bind(null, t.id, "cancelled")}>
                        <ConfirmButton variant="ghost" className="min-h-11 px-2 sm:min-h-9" confirmLabel="Confirm cancel?">Cancel trip</ConfirmButton>
                      </form>
                    )}
                    {t.status === "cancelled" && (
                      <form action={setTripStatus.bind(null, t.id, "scheduled")}>
                        <Button variant="ghost" className="min-h-11 px-2 sm:min-h-9">Restore</Button>
                      </form>
                    )}
                    <DeleteButton compact action={deleteTrip.bind(null, t.id)} name={`the ${time} ${route} trip`} consequence="It disappears from the schedule. Trips with reservations or tickets can't be deleted." />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
