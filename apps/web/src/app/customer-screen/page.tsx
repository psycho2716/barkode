import { requireStaff } from "@/lib/auth";
import { CustomerForm } from "./customer-form";

export const metadata = { title: "Your details · barKode" };

/** For the second monitor: no menu and no links, only the passenger's own details. */
export default async function CustomerScreenPage() {
  const { companyId, company } = await requireStaff();
  return <CustomerForm companyId={companyId} company={company.name} />;
}
