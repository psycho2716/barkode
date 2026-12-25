import Link from "next/link";
import { daysLabel, formatManila, manilaDate, manilaDayRange, WEEKDAYS } from "@barkode/shared";
import { ActionForm } from "@/components/action-form";
import { CancelControls } from "@/components/cancel-controls";
import { DeleteButton } from "@/components/delete-button";
import { Disclosure } from "@/components/disclosure";
import { LoadLine } from "@/components/load-line";
import { SailingNotes } from "@/components/sailing-notes";
import { Button, cn, Empty, Field, focusRing, Input, PageHeader, Select, StatusBadge } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createTrip, removeSchedule, saveSchedule } from "../actions";
import { deleteTrip } from "../delete-actions";

export const metadata = { title: "Schedules · barKode" };

const DAY = 86_400_000;
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

const panel = "rounded-2xl border border-line bg-surface";

type RouteRow = { id: string; active: boolean; origin: { name: string } | null; destination: { name: string } | null };
type VesselRow = { id: string; name: string; active: boolean };

function RouteAndVessel({ routes: allRoutes, vessels: allVessels, routeId, vesselId }: { routes: RouteRow[]; vessels: VesselRow[]; routeId?: string; vesselId?: string }) {
  // A row's own route or vessel stays listed even when inactive, so saving can't move it to another one.
  const routes = allRoutes.filter((r) => r.active || r.id === routeId);
  const vessels = allVessels.filter((v) => v.active || v.id === vesselId);
  return (
    <>
      <Field label="Route">
        <Select name="route_id" defaultValue={routeId} required>
          {routes.map((r) => <option key={r.id} value={r.id}>{r.origin?.name} → {r.destination?.name}</option>)}
        </Select>
      </Field>
      <Field label="Vessel">
        <Select name="vessel_id" defaultValue={vesselId} required>
          {vessels.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </Select>
      </Field>
    </>
  );
}

function ScheduleFields({ routes, vessels, value }: { routes: RouteRow[]; vessels: VesselRow[]; value?: { route_id: string; vessel_id: string; departs_time: string; days: number[] } }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[2fr_2fr_1fr]">
        <RouteAndVessel routes={routes} vessels={vessels} routeId={value?.route_id} vesselId={value?.vessel_id} />
        <Field label="Departs (PHT)"><Input type="time" name="time" defaultValue={value?.departs_time.slice(0, 5) ?? "12:00"} required /></Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink">Days</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map(([n, name]) => (
            <label key={n} className="cursor-pointer">
              <input type="checkbox" name="days" value={n} defaultChecked={value ? value.days.includes(n) : true} className="peer sr-only" />
              <span className="inline-flex min-h-11 min-w-12 items-center justify-center rounded-full border border-line-strong bg-surface px-3 text-sm text-muted peer-checked:border-brand peer-checked:bg-brand peer-checked:font-bold peer-checked:text-on-brand peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-ink">
                {name}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}

export default async function TripsPage({ searchParams }: PageProps<"/admin/trips">) {
  const { companyId } = await requireAdmin();
  const params = await searchParams;
  const start = isDate(params.date) ? params.date : manilaDate(new Date());
  const from = manilaDayRange(start).from;
  const week = Array.from({ length: 7 }, (_, i) => manilaDate(new Date(new Date(from).getTime() + i * DAY + 3_600_000)));
  const day = isDate(params.day) && week.includes(params.day) ? params.day : start;
  const to = new Date(new Date(from).getTime() + 7 * DAY).toISOString();
  const supabase = await createClient();
  const [{ data: trips }, { data: routes }, { data: vessels }, { data: seats }, { data: schedules }] = await Promise.all([
    supabase
      .from("trips")
      .select("id, departs_at, status, schedule_id, original_departs_at, route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)), vessel:vessels(name)")
      .eq("company_id", companyId)
      .gte("departs_at", from)
      .lt("departs_at", to)
      .order("departs_at"),
    supabase
      .from("routes")
      .select("id, active, origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)")
      .eq("company_id", companyId),
    supabase.from("vessels").select("id, name, active").eq("company_id", companyId).order("name"),
    supabase.from("trip_availability").select("trip_id, capacity, seats_left").gte("departs_at", from).lt("departs_at", to),
    supabase
      .from("trip_schedules")
      .select("id, route_id, vessel_id, departs_time, days, route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name), active), vessel:vessels(name, active)")
      .eq("company_id", companyId)
      .order("departs_time"),
  ]);
  const { data: bookings } = await supabase
    .from("reservations")
    .select("trip_id, status, refund_due_at, refunded_at")
    .eq("company_id", companyId)
    .in("trip_id", (trips ?? []).map((t) => t.id))
    .in("status", ["reserved", "issued"]);
  const refunds = (tripId: string) => (bookings ?? []).filter((b) => b.trip_id === tripId && b.refund_due_at && !b.refunded_at).length;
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
      <PageHeader title="Ferry schedules" description="Set each departure once. It repeats every week on the days you pick, in Philippine time." />

      <Disclosure label="Add a departure" panelClassName={panel}>
        <section className="p-4">
          <h2 className="text-[15px] font-semibold text-ink">New weekly departure</h2>
          <p className="mb-4 text-sm text-muted">Sailings are created about two months ahead and keep coming.</p>
          <ActionForm action={saveSchedule}>
            <ScheduleFields routes={routes ?? []} vessels={vessels ?? []} />
            <Button type="submit" className="self-start">Add to timetable</Button>
          </ActionForm>
        </section>
      </Disclosure>

      <h2 className="mt-8 font-display text-2xl leading-none text-ink">Weekly timetable</h2>
      <div className="mt-3">
        {!schedules?.length ? (
          <Empty>No weekly departures yet. Use “Add a departure”, for example 12:00 PM every day.</Empty>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {schedules.map((s) => {
              const route = `${s.route?.origin?.name} → ${s.route?.destination?.name}`;
              // A time of day, not a moment: printed through any Manila date.
              const time = formatManila(`2000-01-01T${s.departs_time}+08:00`, "time");
              const paused = !s.route?.active ? "route is inactive" : !s.vessel?.active ? "vessel is out of service" : null;
              return (
                <li key={s.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3">
                  <p className="w-24 shrink-0 font-display text-2xl leading-none whitespace-nowrap text-ink">{time}</p>
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="text-sm font-medium text-ink">{route}</p>
                    <p className="text-sm text-muted">{daysLabel(s.days)}, {s.vessel?.name}</p>
                    {paused && <p className="text-sm text-warn">No new sailings are being added: the {paused}. Ones already listed stay until you cancel them.</p>}
                  </div>
                  <div className="ml-auto flex flex-wrap items-start justify-end gap-1 has-[[role=group]]:w-full has-[details[open]]:w-full [&:has(details[open])>button]:hidden">
                    <Disclosure label={<>Edit<span className="sr-only"> the {time} {route} departure</span></>} icon="edit" className="open:w-full">
                      <ActionForm action={saveSchedule} resetOnSuccess={false}>
                        <input type="hidden" name="id" value={s.id} />
                        <ScheduleFields routes={routes ?? []} vessels={vessels ?? []} value={s} />
                        <p className="text-xs text-muted">Sailings that already have passengers keep their old time and vessel.</p>
                        <Button type="submit" className="self-start">Save changes</Button>
                      </ActionForm>
                    </Disclosure>
                    <DeleteButton compact label="Remove" action={removeSchedule.bind(null, s.id)} name={`the ${time} ${route} departure`} consequence="Its coming sailings are taken off. Sailings with passengers stay." />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <h2 className="mt-8 mb-1 font-display text-2xl leading-none text-ink">Sailings by date</h2>
      <p className="mb-3 text-sm text-muted">Cancel a sailing to skip one day; the timetable carries on.</p>

      <Disclosure label="Add a one-time sailing" panelClassName={panel}>
        <section className="p-4">
          <h2 className="text-[15px] font-semibold text-ink">One-time sailing</h2>
          <p className="mb-4 text-sm text-muted">For an extra trip, such as a holiday rush.</p>
          <ActionForm action={createTrip} className="lg:grid lg:grid-cols-[2fr_2fr_1fr_1fr_auto] lg:items-end">
            <RouteAndVessel routes={routes ?? []} vessels={vessels ?? []} />
            <Field label="Date"><Input type="date" name="date" defaultValue={day} required /></Field>
            <Field label="Departs (PHT)"><Input type="time" name="time" defaultValue="06:00" required /></Field>
            <Button type="submit">Add sailing</Button>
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
          <Empty>No sailings on {formatManila(noon(day), "weekday")}.</Empty>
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
                    <SailingNotes trip={t} />
                    {refunds(t.id) > 0 && <Link href="/manifests" className="block text-sm font-semibold text-warn underline underline-offset-4">{refunds(t.id)} refund{refunds(t.id) === 1 ? "" : "s"} to give</Link>}
                    <p className="text-sm text-muted">{t.vessel?.name}{s ? <span className="tnum">, {s.left} of {s.capacity} seats left</span> : null}</p>
                    {s && s.capacity > 0 && t.status !== "cancelled" && <LoadLine taken={s.capacity - s.left} capacity={s.capacity} className="mt-1.5 w-full max-w-56" />}
                  </div>
                  <StatusBadge status={t.status} />
                  <div className="col-span-3 flex flex-wrap items-center justify-end gap-1 sm:ml-auto has-[[role=group]]:w-full">
                    <Link href={`/manifests/${t.id}`} className={cn("inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-brand-ink underline-offset-4 hover:underline sm:min-h-9", focusRing)}>
                      Manifest<span className="sr-only"> for {time} {route}</span>
                    </Link>
                    {["scheduled", "boarding", "cancelled"].includes(t.status) && (
                      <CancelControls
                        tripId={t.id}
                        cancelled={t.status === "cancelled"}
                        paid={(bookings ?? []).filter((b) => b.trip_id === t.id && b.status === "issued").length}
                        unpaid={(bookings ?? []).filter((b) => b.trip_id === t.id && b.status === "reserved").length}
                      />
                    )}
                    {!t.schedule_id && (
                      <DeleteButton compact action={deleteTrip.bind(null, t.id)} name={`the ${time} ${route} trip`} consequence="It disappears from the schedule. Trips with reservations or tickets can't be deleted." />
                    )}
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
