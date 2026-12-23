import { ActionForm } from "@/components/action-form";
import { PlacePicker } from "@/components/place-picker";
import { Badge, Button, Card, Field, Input, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { saveBranch } from "./actions";

export const metadata = { title: "Branches · barKode" };

interface Branch {
  id: string; name: string; province_code: string; province: string; municipality_code: string; municipality: string;
  zip_code: string; address: string | null; phone: string | null; active: boolean; branch_routes: { route_id: string }[];
}

function BranchForm({ branch, routes }: { branch?: Branch; routes: { id: string; label: string }[] }) {
  return (
    <ActionForm action={saveBranch} resetOnSuccess={!branch}>
      {branch && <input type="hidden" name="id" value={branch.id} />}
      <Field label="Branch name"><Input name="name" defaultValue={branch?.name} placeholder="e.g. Calapan branch…" required minLength={2} maxLength={120} /></Field>
      <PlacePicker provinceCode={branch?.province_code} municipalityCode={branch?.municipality_code} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[8rem_1fr]">
        <Field label="ZIP code"><Input name="zip_code" defaultValue={branch?.zip_code} inputMode="numeric" pattern="\d{4}" maxLength={4} required /></Field>
        <Field label="Street address"><Input name="address" defaultValue={branch?.address ?? ""} maxLength={300} /></Field>
      </div>
      <Field label="Branch phone"><Input name="phone" type="tel" defaultValue={branch?.phone ?? ""} maxLength={30} /></Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Routes this branch handles</legend>
        {routes.length === 0 ? (
          <p className="text-sm text-muted">Add a route under Routes &amp; fares first.</p>
        ) : (
          <div className="flex flex-col gap-1">
            {routes.map((r) => (
              <label key={r.id} className="flex min-h-8 items-center gap-2 text-sm">
                <input type="hidden" name="shown_route_id" value={r.id} />
                <input type="checkbox" name="route_id" value={r.id} defaultChecked={branch?.branch_routes.some((l) => l.route_id === r.id)} className="size-4" />
                {r.label}
              </label>
            ))}
          </div>
        )}
      </fieldset>
      {branch && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={branch.active} className="size-4" /> Open (shown to passengers)
        </label>
      )}
      <Button type="submit" className="self-start">{branch ? "Save branch" : "Add branch"}</Button>
    </ActionForm>
  );
}

export default async function BranchesPage() {
  const { companyId } = await requireAdmin();
  const supabase = await createClient();
  const [{ data: branches }, { data: routeRows }] = await Promise.all([
    supabase.from("company_branches").select("*, branch_routes(route_id)").eq("company_id", companyId).order("name"),
    supabase
      .from("routes")
      .select("id, origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)")
      .eq("company_id", companyId)
      .eq("active", true)
      .order("created_at"),
  ]);
  const routes = (routeRows ?? []).map((r) => ({ id: r.id, label: `${r.origin?.name} → ${r.destination?.name}` }));
  return (
    <>
      <PageHeader title="Branches" description="Passengers see the sailings of branches in their own city or municipality. A route with no branch is hidden from them." />
      <div className="grid grid-cols-1 items-start gap-6 [&>*]:min-w-0 lg:grid-cols-2">
        {(branches ?? []).map((b) => (
          <Card
            key={b.id}
            title={b.name}
            description={`${b.municipality}, ${b.province} ${b.zip_code}`}
            actions={b.active ? <Badge tone="ok">Open</Badge> : <Badge tone="warn">Closed</Badge>}
          >
            <BranchForm branch={b} routes={routes} />
          </Card>
        ))}
        <Card title="Add a branch">
          <BranchForm routes={routes} />
        </Card>
      </div>
    </>
  );
}
