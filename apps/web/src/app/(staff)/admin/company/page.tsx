import { ActionForm } from "@/components/action-form";
import { Button, Card, Field, Input, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { saveCompany } from "../actions";

export const metadata = { title: "Company · barKode" };

export default async function CompanyPage() {
  const { company } = await requireAdmin();
  return (
    <>
      <PageHeader title="Company profile" description="Passengers see your company name on trips and tickets in the barKode app." />
      <div className="flex max-w-2xl flex-col gap-6">
        <Card title={company.name}>
          <ActionForm action={saveCompany} resetOnSuccess={false}>
            <Field label="Company name"><Input name="name" defaultValue={company.name} required minLength={2} maxLength={120} /></Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Registration number"><Input name="registration_no" defaultValue={company.registration_no ?? ""} maxLength={80} /></Field>
              <Field label="Office phone"><Input name="contact_phone" type="tel" defaultValue={company.contact_phone ?? ""} maxLength={30} /></Field>
            </div>
            <Field label="Contact email"><Input name="contact_email" type="email" defaultValue={company.contact_email} required /></Field>
            <Field label="Office address"><Input name="address" defaultValue={company.address ?? ""} maxLength={300} /></Field>
            <Button type="submit">Save company</Button>
          </ActionForm>
        </Card>
        <Card title="Seat counter" description="Put this in the counter's config.h as COMPANY_ID so it shows only your trips.">
          <code className="block rounded-md bg-slate-100 px-3 py-2 font-mono text-sm break-all select-all dark:bg-slate-800">{company.id}</code>
        </Card>
      </div>
    </>
  );
}
