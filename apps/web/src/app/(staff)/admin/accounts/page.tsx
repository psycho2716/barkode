import { formatManila } from "@barkode/shared";
import { ActionForm } from "@/components/action-form";
import { Badge, Button, Card, Field, Input, PageHeader, Select, StatusBadge, Table, Td, Th } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { supabaseSecretKey } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { createStaffAccount } from "../actions";
import { AccountControls } from "./controls";

export const metadata = { title: "Accounts · barKode" };

export default async function AccountsPage({ searchParams }: PageProps<"/admin/accounts">) {
  const session = await requireAdmin();
  const { filter } = await searchParams;
  const supabase = await createClient();
  const { data: accounts } = await supabase.rpc("account_directory");
  const shown = (accounts ?? []).filter((a) =>
    filter === "staff" ? a.is_member : filter === "passengers" ? !a.is_member : filter === "suspended" ? a.suspended : true,
  );
  const canCreate = supabaseSecretKey() !== null;

  return (
    <>
      <PageHeader
        title="Accounts"
        description={`${session.company.name} staff, and the passengers who have booked with you. Passengers sign up in the app; staff accounts are created here.`}
      />
      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-[1fr_320px]">
        <Card
          title={`${shown.length} account${shown.length === 1 ? "" : "s"}`}
          actions={
            <nav className="flex gap-1 text-sm">
              {[["", "All"], ["staff", "Staff"], ["passengers", "Passengers"], ["suspended", "Suspended"]].map(([v, label]) => (
                <a key={v} href={v ? `?filter=${v}` : "?"} className={`rounded-md px-2 py-1 ${(filter ?? "") === v ? "bg-slate-200 dark:bg-slate-800" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}>
                  {label}
                </a>
              ))}
            </nav>
          }
        >
          <Table>
            <thead>
              <tr><Th>Name</Th><Th>Email</Th><Th>Role</Th><Th>ID mismatches</Th><Th>Joined</Th><Th /></tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id}>
                  <Td>
                    {a.full_name || "—"}
                    {a.suspended && <span className="ml-2"><Badge tone="red">Suspended</Badge></span>}
                  </Td>
                  <Td>{a.email}</Td>
                  <Td><StatusBadge status={a.role} /></Td>
                  <Td>{a.mismatch_count}</Td>
                  <Td>{formatManila(a.created_at, "date")}</Td>
                  <Td className="text-right">
                    <AccountControls userId={a.id} role={a.role} suspended={a.suspended} self={a.id === session.userId} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <Card title="Create a staff account" description="The account is ready to use at once; give the person the temporary password.">
          {canCreate ? (
            <ActionForm action={createStaffAccount}>
              <Field label="Full name"><Input name="full_name" required /></Field>
              <Field label="Email"><Input name="email" type="email" required /></Field>
              <Field label="Temporary password" hint="At least 10 characters."><Input name="password" type="text" minLength={10} required autoComplete="off" /></Field>
              <Field label="Role">
                <Select name="role" defaultValue="staff">
                  <option value="staff">Booth staff</option>
                  <option value="admin">Admin</option>
                </Select>
              </Field>
              <Button type="submit">Create account</Button>
            </ActionForm>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Set <code>SUPABASE_SECRET_KEY</code> on the server to create staff accounts here. Meanwhile, an existing
              account can be promoted with the role menu.
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
