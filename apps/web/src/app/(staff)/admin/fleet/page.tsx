import { ActionForm } from "@/components/action-form";
import { DeleteButton } from "@/components/delete-button";
import { Disclosure } from "@/components/disclosure";
import { Badge, Button, Card, Empty, Field, Input, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addClass, addVessel, saveSeats, setVesselActive } from "../actions";
import { deleteClass, deleteVessel } from "../delete-actions";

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
      <div className="grid grid-cols-1 items-start gap-6 [&>*]:min-w-0 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-4">
          <Disclosure label="Add vessel" panelClassName="max-w-xl rounded-lg border border-line bg-surface p-4">
            <ActionForm action={addVessel} className="sm:flex-row sm:items-end">
              <Field label="Vessel name" className="flex-1"><Input name="name" placeholder="MV Sample Star…" required /></Field>
              <Button type="submit">Add vessel</Button>
            </ActionForm>
          </Disclosure>
          {!vessels?.length && <Empty>No vessels yet. Add one, then set its seats.</Empty>}
          {vessels?.map((v) => {
            const total = classes?.reduce((n, c) => n + (seatsOf(v.id, c.id) ?? 0), 0) ?? 0;
            return (
              <Card
                key={v.id}
                title={v.name}
                description={<span className="tnum">{total} seats</span>}
                actions={
                  <div className="flex flex-wrap items-center gap-2 has-[[role=group]]:w-full">
                    {v.active ? <Badge tone="ok">In service</Badge> : <Badge tone="warn">Out of service</Badge>}
                    <form action={setVesselActive.bind(null, v.id, !v.active)}>
                      <Button variant="secondary">{v.active ? "Take out" : "Return"}</Button>
                    </form>
                    <DeleteButton compact action={deleteVessel.bind(null, v.id)} name={v.name} consequence="Its seat setup goes with it. Vessels with trips can't be deleted." />
                  </div>
                }
              >
                <ActionForm action={saveSeats} resetOnSuccess={false}>
                  <input type="hidden" name="vessel_id" value={v.id} />
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]">
                    {classes?.map((c) => (
                      <Field key={c.id} label={`${c.name} seats`}>
                        <Input name={`seats_${c.id}`} type="number" min={0} inputMode="numeric" defaultValue={seatsOf(v.id, c.id) ?? ""} placeholder="0" />
                      </Field>
                    ))}
                  </div>
                  <Button type="submit" variant="secondary" className="self-start">Save seats</Button>
                </ActionForm>
              </Card>
            );
          })}
        </div>
        <Card title="Accommodation classes">
          <ul className="mb-3 divide-y divide-line">
            {classes?.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-1">
                <span className="text-sm font-medium text-ink">{c.name}</span>
                <DeleteButton compact action={deleteClass.bind(null, c.id)} name={`the ${c.name} class`} consequence="Only a class with no seats, fares or sailed trips can be deleted." />
              </li>
            ))}
          </ul>
          <Disclosure label="Add class">
            <ActionForm action={addClass}>
              <Field label="Class name"><Input name="name" placeholder="e.g. Cabin…" required /></Field>
              <Field label="Order" hint="Lower numbers are listed first."><Input name="sort_order" type="number" className="w-24" defaultValue={(classes?.length ?? 0) + 1} /></Field>
              <Button type="submit" className="self-start">Add class</Button>
            </ActionForm>
          </Disclosure>
        </Card>
      </div>
    </>
  );
}
