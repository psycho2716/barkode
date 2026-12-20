import { ActionForm } from "@/components/action-form";
import { Badge, Button, Card, Field, Input, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addClass, addVessel, saveSeats, setVesselActive } from "../actions";

export const metadata = { title: "Vessels & classes · barKode" };

export default async function FleetPage() {
  const { companyId } = await requireAdmin();
  const supabase = await createClient();
  const [{ data: classes }, { data: vessels }, { data: seats }] = await Promise.all([
    supabase.from("accommodation_classes").select("*").eq("company_id", companyId).order("sort_order"),
    supabase.from("vessels").select("*").eq("company_id", companyId).order("name"),
    supabase.from("vessel_seats").select("*, vessel:vessels!inner(company_id)").eq("vessel.company_id", companyId),
  ]);
  const seatsOf = (vesselId: string, classId: string) =>
    seats?.find((s) => s.vessel_id === vesselId && s.class_id === classId)?.seats;

  return (
    <>
      <PageHeader title="Vessels and accommodation classes" description="Seats per class decide how many tickets each trip can sell." />
      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-2">
        <Card title="Accommodation classes">
          <ul className="mb-4 flex flex-wrap gap-2">
            {classes?.map((c) => <li key={c.id}><Badge>{c.name}</Badge></li>)}
          </ul>
          <ActionForm action={addClass} className="sm:flex-row sm:items-end">
            <Field label="Class name" className="flex-1"><Input name="name" placeholder="e.g. Cabin…" required /></Field>
            <Field label="Order"><Input name="sort_order" type="number" className="w-20" defaultValue={(classes?.length ?? 0) + 1} /></Field>
            <Button type="submit">Add class</Button>
          </ActionForm>
        </Card>
        <Card title="Add a vessel">
          <ActionForm action={addVessel} className="sm:flex-row sm:items-end">
            <Field label="Vessel name" className="flex-1"><Input name="name" placeholder="MV Sample Star…" required /></Field>
            <Button type="submit">Add vessel</Button>
          </ActionForm>
        </Card>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-2">
        {vessels?.map((v) => (
          <Card
            key={v.id}
            title={v.name}
            actions={
              <form action={setVesselActive.bind(null, v.id, !v.active)} className="flex items-center gap-2">
                {v.active ? <Badge tone="green">In service</Badge> : <Badge tone="amber">Out of service</Badge>}
                <Button variant="secondary" className="px-2 py-1">{v.active ? "Take out" : "Return"}</Button>
              </form>
            }
          >
            <ActionForm action={saveSeats} resetOnSuccess={false}>
              <input type="hidden" name="vessel_id" value={v.id} />
              <div className="grid grid-cols-3 gap-3">
                {classes?.map((c) => (
                  <Field key={c.id} label={`${c.name} seats`}>
                    <Input name={`seats_${c.id}`} type="number" min={0} defaultValue={seatsOf(v.id, c.id) ?? ""} placeholder="0" />
                  </Field>
                ))}
              </div>
              <Button type="submit" variant="secondary" className="self-start">Save seats</Button>
            </ActionForm>
          </Card>
        ))}
      </div>
    </>
  );
}
