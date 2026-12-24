import { ID_TYPE_LABELS, type IdType } from "@barkode/shared";
import { ActionForm } from "@/components/action-form";
import { Button, Card, Field, Input, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { saveDiscount } from "../actions";

export const metadata = { title: "Discounts · barKode" };

export default async function DiscountsPage() {
  const { companyId } = await requireAdmin();
  const supabase = await createClient();
  const { data: discounts } = await supabase.from("discount_types").select("*").eq("company_id", companyId).order("sort_order");
  return (
    <>
      <PageHeader
        title="Discounts"
        description="Percent off the base fare. A discount applies only once the traveler's ID is verified; issued tickets keep the fare they were sold at. These four are built in, so they can be renamed or changed but not deleted."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {discounts?.map((d) => (
          <Card
            key={d.id}
            title={d.name}
            description={[
              d.requires_id ? "Staff check the ID" : "No ID needed",
              d.min_age ? `age ${d.min_age}+ on the trip date` : null,
              d.required_id_type ? `ID type: ${ID_TYPE_LABELS[d.required_id_type as IdType]}` : null,
            ]
              .filter(Boolean)
              .join(", ")}
          >
            <ActionForm action={saveDiscount} resetOnSuccess={false}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_6.5rem_auto]">
              <input type="hidden" name="id" value={d.id} />
              <Field label="Name" className="col-span-2 sm:col-span-1"><Input name="name" defaultValue={d.name} required /></Field>
              <Field label="Percent off">
                <Input name="percent" type="number" step="0.01" min={0} max={100} defaultValue={d.percent} disabled={d.code === "regular"} />
              </Field>
              {d.code === "regular" && <input type="hidden" name="percent" value="0" />}
              <Button type="submit" variant="secondary" className="min-h-11 sm:min-h-9">Save</Button>
              </div>
            </ActionForm>
          </Card>
        ))}
      </div>
    </>
  );
}
