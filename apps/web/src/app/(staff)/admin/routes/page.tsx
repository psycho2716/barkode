import { ActionForm } from "@/components/action-form";
import { DeleteButton } from "@/components/delete-button";
import { Disclosure } from "@/components/disclosure";
import { Badge, Button, Card, cn, Empty, Field, focusRing, Input, PageHeader, Select } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addPort, addRoute, addService, saveFares, setRouteActive, updateService } from "../actions";
import { deleteRoute, deleteService } from "../delete-actions";

export const metadata = { title: "Routes & fares · barKode" };

const pesos = (centavos: number | undefined) => (centavos === undefined ? "" : (centavos / 100).toFixed(2));
const short = (name: string | undefined) => name?.replace(" Port", "");
const check = "size-5 sm:size-4";
const checkLabel = "flex min-h-11 items-center gap-2 text-sm sm:min-h-9";

export default async function RoutesPage({ searchParams }: PageProps<"/admin/routes">) {
  const { companyId } = await requireAdmin();
  const { route: routeParam } = await searchParams;
  const supabase = await createClient();
  const [{ data: ports }, { data: routes }, { data: classes }, { data: fares }, { data: services }, { data: links }] = await Promise.all([
    supabase.from("ports").select("*").order("name"),
    supabase
      .from("routes")
      .select("*, origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)")
      .eq("company_id", companyId)
      .order("created_at"),
    supabase.from("accommodation_classes").select("*").eq("company_id", companyId).order("sort_order"),
    supabase.from("fares").select("*, route:routes!inner(company_id)").eq("route.company_id", companyId),
    supabase.from("service_rates").select("*, route:routes!inner(company_id)").eq("route.company_id", companyId).order("price_centavos"),
    supabase.from("branch_routes").select("route_id, branch:company_branches!inner(company_id, active)").eq("branch.company_id", companyId).eq("branch.active", true),
  ]);
  const r = routes?.find((x) => x.id === routeParam) ?? routes?.[0];
  const fareOf = (routeId: string, classId: string) =>
    fares?.find((f) => f.route_id === routeId && f.class_id === classId)?.price_centavos;
  const routeServices = services?.filter((s) => s.route_id === r?.id) ?? [];
  const title = r ? `${r.origin?.name} → ${r.destination?.name}` : "";

  return (
    <>
      <PageHeader title="Routes, fares and services" description="Ticket prices per class, and vehicle or cargo rates, for each route. Prices are in pesos." />

      <div className="flex flex-wrap items-start gap-3 has-[details[open]]:flex-col has-[details[open]]:items-stretch">
        <Disclosure label="Add route" panelClassName="max-w-xl rounded-lg border border-line bg-surface p-4">
          <ActionForm action={addRoute}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="From">
                <Select name="origin_port_id" required>
                  {ports?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
              <Field label="To">
                <Select name="destination_port_id" required defaultValue={ports?.[1]?.id}>
                  {ports?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Sailing time (minutes)">
              <Input type="number" name="duration_min" min={1} defaultValue={120} required />
            </Field>
            <Button type="submit" className="self-start">Add route</Button>
          </ActionForm>
        </Disclosure>
        <Disclosure label={`Ports (${ports?.length ?? 0})`} icon="more" panelClassName="max-w-xl rounded-lg border border-line bg-surface p-4">
          <ul className="mb-3 flex flex-wrap gap-2">
            {ports?.map((p) => <li key={p.id}><Badge>{p.name}{p.city ? `, ${p.city}` : ""}</Badge></li>)}
          </ul>
          <p className="mb-4 text-xs text-muted">Ports are shared by every ferry company, so they can’t be deleted here.</p>
          <ActionForm action={addPort} className="sm:flex-row sm:items-end">
            <Field label="Port name" className="flex-1"><Input name="name" required /></Field>
            <Field label="City" className="flex-1"><Input name="city" /></Field>
            <Button type="submit">Add port</Button>
          </ActionForm>
        </Disclosure>
      </div>

      {!r ? (
        <div className="mt-6"><Empty>No routes yet. Use “Add route” to make the first one.</Empty></div>
      ) : (
        <div className="mt-6 grid grid-cols-1 items-start gap-4 [&>*]:min-w-0 xl:grid-cols-[220px_minmax(0,1fr)]">
          <nav aria-label="Routes" className="flex flex-wrap gap-2 xl:flex-col">
            {routes!.map((x) => {
              const on = x.id === r.id;
              return (
                <a
                  key={x.id}
                  href={`?route=${x.id}`}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center rounded-lg border px-3 text-sm",
                    focusRing,
                    on ? "border-brand bg-brand-soft font-semibold text-brand-ink" : "border-line bg-surface text-ink-2 hover:border-line-strong",
                  )}
                >
                  {short(x.origin?.name)} → {short(x.destination?.name)}
                  {!x.active && " (inactive)"}
                </a>
              );
            })}
          </nav>

          <Card
            key={r.id}
            title={title}
            description={`${r.duration_min} min sailing`}
            actions={
              <div className="flex flex-wrap items-center gap-2 has-[[role=group]]:w-full">
                {r.active ? <Badge tone="ok">Active</Badge> : <Badge tone="warn">Inactive</Badge>}
                <form action={setRouteActive.bind(null, r.id, !r.active)}>
                  <Button variant="secondary">{r.active ? "Deactivate" : "Activate"}</Button>
                </form>
                <DeleteButton action={deleteRoute.bind(null, r.id)} name={`${short(r.origin?.name)} → ${short(r.destination?.name)}`} consequence="Its fares and services go with it. Routes with trips can't be deleted." />
              </div>
            }
          >
            {!links?.some((l) => l.route_id === r.id) && (
              <p className="mb-4 rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
                Hidden from passengers: no open branch handles this route. <a href="/admin/branches" className="font-medium underline">Set up branches</a>
              </p>
            )}

            <h3 className="mb-2 text-sm font-semibold">Fares per passenger</h3>
            <ActionForm action={saveFares} resetOnSuccess={false}>
              <input type="hidden" name="route_id" value={r.id} />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {classes?.map((c) => (
                  <Field key={c.id} label={`${c.name} (₱)`}>
                    <Input name={`fare_${c.id}`} inputMode="decimal" defaultValue={pesos(fareOf(r.id, c.id))} placeholder="Not sold" />
                  </Field>
                ))}
              </div>
              <Button type="submit" variant="secondary" className="self-start">Save fares</Button>
            </ActionForm>

            <h3 className="mt-6 text-sm font-semibold">Vehicles and cargo</h3>
            <p className="mb-2 text-xs text-muted">“Free” is how many passengers ride free with one vehicle, the driver included. Use 0 for cargo.</p>
            {!routeServices.length && <p className="py-2 text-sm text-muted">No vehicle or cargo rates on this route yet.</p>}
            <ul className="divide-y divide-line border-y border-line">
              {routeServices.map((s) => (
                <li key={s.id} className="flex flex-wrap items-end gap-x-3 gap-y-2 py-3">
                  <p className="basis-full text-sm font-medium text-ink lg:basis-40 lg:self-center">
                    {s.name}
                    {s.needs_plate_number && <span className="ml-1 text-xs font-normal text-muted">(plate)</span>}
                  </p>
                  <ActionForm action={updateService} resetOnSuccess={false} className="min-w-0 flex-1 gap-2">
                    <input type="hidden" name="id" value={s.id} />
                    <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                      <Field label="Price (₱)"><Input name="price" inputMode="decimal" defaultValue={pesos(s.price_centavos)} className="w-28" aria-label={`${s.name} price`} /></Field>
                      <Field label="Free"><Input name="free_passengers" type="number" min={0} max={10} defaultValue={s.free_passengers} className="w-20" aria-label={`${s.name} free passengers`} /></Field>
                      <label className={checkLabel}><input type="checkbox" name="active" defaultChecked={s.active} className={check} /> Offered</label>
                      <label className={checkLabel}><input type="checkbox" name="needs_driver" defaultChecked={s.needs_driver} className={check} /> Driver</label>
                      <Button type="submit" variant="secondary">Save</Button>
                    </div>
                  </ActionForm>
                  <DeleteButton compact action={deleteService.bind(null, s.id)} name={s.name} consequence="It's removed from this route. A service already on a reservation can't be deleted." />
                </li>
              ))}
            </ul>

            <Disclosure label="Add a vehicle or cargo rate" className="mt-3">
              <ActionForm action={addService} className="sm:flex-row sm:flex-wrap sm:items-end">
                <input type="hidden" name="route_id" value={r.id} />
                <Field label="New service" className="flex-1"><Input name="name" placeholder="e.g. Van…" required /></Field>
                <Field label="Price (₱)"><Input name="price" inputMode="decimal" className="w-28" required /></Field>
                <Field label="Free"><Input name="free_passengers" type="number" min={0} max={10} defaultValue={0} className="w-20" /></Field>
                <label className={checkLabel}><input type="checkbox" name="needs_plate_number" defaultChecked className={check} /> Plate</label>
                <label className={checkLabel}><input type="checkbox" name="needs_driver" defaultChecked className={check} /> Has a driver</label>
                <Button type="submit" variant="secondary">Add</Button>
              </ActionForm>
            </Disclosure>
          </Card>
        </div>
      )}
    </>
  );
}
