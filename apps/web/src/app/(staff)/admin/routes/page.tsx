import { ActionForm } from "@/components/action-form";
import { Badge, Button, Card, Field, Input, PageHeader, Select, Table, Td, Th } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addPort, addRoute, addService, saveFares, setRouteActive, updateService } from "../actions";

export const metadata = { title: "Routes & fares · barKode" };

const pesos = (centavos: number | undefined) => (centavos === undefined ? "" : (centavos / 100).toFixed(2));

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
  const selected = routes?.find((r) => r.id === routeParam) ?? routes?.[0];
  const fareOf = (routeId: string, classId: string) =>
    fares?.find((f) => f.route_id === routeId && f.class_id === classId)?.price_centavos;

  return (
    <>
      <PageHeader title="Routes, fares and services" description="Ticket prices per class and vehicle or cargo rates per route. Prices are in pesos." />
      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-2">
        <Card title="Ports">
          <ul className="mb-4 flex flex-wrap gap-2">
            {ports?.map((p) => (
              <li key={p.id}>
                <Badge>{p.name}{p.city ? ` · ${p.city}` : ""}</Badge>
              </li>
            ))}
          </ul>
          <ActionForm action={addPort} className="sm:flex-row sm:items-end">
            <Field label="Port name" className="flex-1">
              <Input name="name" required />
            </Field>
            <Field label="City" className="flex-1">
              <Input name="city" />
            </Field>
            <Button type="submit">Add port</Button>
          </ActionForm>
        </Card>
        <Card title="Add a route">
          <ActionForm action={addRoute}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="From">
                <Select name="origin_port_id" required>
                  {ports?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
              <Field label="To">
                <Select name="destination_port_id" required>
                  {ports?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Sailing time (minutes)">
              <Input type="number" name="duration_min" min={1} defaultValue={120} required />
            </Field>
            <Button type="submit">Add route</Button>
          </ActionForm>
        </Card>
      </div>

      {routes?.length ? (
        <nav aria-label="Routes" className="mt-6 flex flex-wrap gap-2">
          {routes.map((r) => {
            const on = r.id === selected?.id;
            return (
              <a
                key={r.id}
                href={`?route=${r.id}`}
                aria-current={on ? "page" : undefined}
                className={`rounded-full border px-3 py-1.5 text-sm ${on ? "border-brand bg-brand-soft font-semibold text-brand-ink" : "border-line-strong hover:bg-surface-2"}`}
              >
                {r.origin?.name?.replace(" Port", "")} → {r.destination?.name?.replace(" Port", "")}
                {!r.active && " (inactive)"}
              </a>
            );
          })}
        </nav>
      ) : null}
      <div className="mt-4 flex flex-col gap-6">
        {routes?.filter((r) => r.id === selected?.id).map((r) => (
          <Card
            key={r.id}
            title={`${r.origin?.name} → ${r.destination?.name}`}
            description={`${r.duration_min} min sailing`}
            actions={
              <form action={setRouteActive.bind(null, r.id, !r.active)} className="flex items-center gap-2">
                {r.active ? <Badge tone="ok">Active</Badge> : <Badge tone="warn">Inactive</Badge>}
                <Button variant="secondary" className="px-2 py-1">{r.active ? "Deactivate" : "Activate"}</Button>
              </form>
            }
          >
            {!links?.some((l) => l.route_id === r.id) && (
              <p className="mb-4 rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
                Hidden from passengers: no open branch handles this route. <a href="/admin/branches" className="font-medium underline">Set up branches</a>
              </p>
            )}
            <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-2">
              <div>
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
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold">Services (vehicles and cargo)</h3>
                <p className="mb-2 text-xs text-muted">“Free” is how many passengers ride free with one vehicle, the driver included. Use 0 for cargo.</p>
                <Table>
                  <thead>
                    <tr><Th>Service</Th><Th>Price (₱) · Free · Offered</Th><Th /></tr>
                  </thead>
                  <tbody>
                    {services?.filter((s) => s.route_id === r.id).map((s) => (
                      <tr key={s.id}>
                        <Td>
                          {s.name}
                          {s.needs_plate_number && <span className="ml-1 text-xs text-muted">(plate)</span>}
                        </Td>
                        <Td colSpan={2}>
                          <ActionForm action={updateService} resetOnSuccess={false} className="flex-row items-center">
                            <input type="hidden" name="id" value={s.id} />
                            <Input name="price" inputMode="decimal" defaultValue={pesos(s.price_centavos)} className="w-28" aria-label={`${s.name} price`} />
                            <Input name="free_passengers" type="number" min={0} max={10} defaultValue={s.free_passengers} className="w-16" aria-label={`${s.name} free passengers`} />
                            <input type="checkbox" name="active" defaultChecked={s.active} aria-label="Offered" className="size-4" />
                            <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="needs_driver" defaultChecked={s.needs_driver} className="size-4" /> Driver</label>
                            <Button type="submit" variant="ghost" className="px-2 py-1">Save</Button>
                          </ActionForm>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <ActionForm action={addService} className="mt-3 sm:flex-row sm:items-end">
                  <input type="hidden" name="route_id" value={r.id} />
                  <Field label="New service" className="flex-1"><Input name="name" placeholder="e.g. Van…" required /></Field>
                  <Field label="Price (₱)"><Input name="price" inputMode="decimal" className="w-28" required /></Field>
                  <Field label="Free"><Input name="free_passengers" type="number" min={0} max={10} defaultValue={0} className="w-16" /></Field>
                  <label className="flex items-center gap-1 pb-2 text-sm"><input type="checkbox" name="needs_plate_number" defaultChecked /> Plate</label>
                  <label className="flex items-center gap-1 pb-2 text-sm"><input type="checkbox" name="needs_driver" defaultChecked /> Has a driver</label>
                  <Button type="submit" variant="secondary">Add</Button>
                </ActionForm>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
