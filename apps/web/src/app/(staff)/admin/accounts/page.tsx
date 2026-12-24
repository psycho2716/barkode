import { formatManila } from "@barkode/shared";
import { ActionForm } from "@/components/action-form";
import { Disclosure } from "@/components/disclosure";
import { PasswordField } from "@/components/password-field";
import { Badge, Button, Card, cn, Empty, Field, focusRing, Input, PageHeader, Select, StatusBadge } from "@/components/ui";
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
      <section className="mb-4">
        <Disclosure label="Create a staff account" panelClassName="max-w-xl rounded-lg border border-line bg-surface p-4">
          <p className="mb-4 text-sm text-muted">The account is ready to use at once; give the person the temporary password.</p>
          {canCreate ? (
            <ActionForm action={createStaffAccount}>
              <Field label="Full name"><Input name="full_name" required /></Field>
              <Field label="Email"><Input name="email" type="email" required /></Field>
              <PasswordField label="Temporary password" hint="At least 10 characters." name="password" minLength={10} required autoComplete="new-password" />
              <Field label="Role">
                <Select name="role" defaultValue="staff">
                  <option value="staff">Booth staff</option>
                  <option value="admin">Admin</option>
                </Select>
              </Field>
              <Button type="submit" className="self-start">Create account</Button>
            </ActionForm>
          ) : (
            <p className="text-sm text-ink-2">
              Set <code>SUPABASE_SECRET_KEY</code> on the server to create staff accounts here.
            </p>
          )}
        </Disclosure>
      </section>
      <Card
        title={`${shown.length} account${shown.length === 1 ? "" : "s"}`}
        actions={
          <nav aria-label="Filter accounts" className="flex flex-wrap gap-1 text-sm">
            {[["", "All"], ["staff", "Staff"], ["passengers", "Passengers"], ["suspended", "Suspended"]].map(([v, label]) => {
              const on = (filter ?? "") === v;
              return (
                <a key={v} href={v ? `?filter=${v}` : "?"} aria-current={on ? "page" : undefined} className={cn("inline-flex min-h-11 items-center rounded-md px-3 sm:min-h-8", focusRing, on ? "bg-brand-soft font-medium text-brand-ink" : "text-ink-2 hover:bg-surface-2")}>
                  {label}
                </a>
              );
            })}
          </nav>
        }
      >
        {!shown.length ? (
          <Empty>No accounts here.</Empty>
        ) : (
          <ul className="-my-4 divide-y divide-line">
            {shown.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="text-sm font-medium break-words text-ink">{a.full_name || "No name"}{a.id === session.userId && <span className="font-normal text-muted"> (you)</span>}</p>
                  <p className="text-sm break-all text-muted">{a.email}</p>
                  <p className="text-xs text-muted">Joined {formatManila(a.created_at, "date")}</p>
                </div>
                <div className="flex gap-2">
                  <StatusBadge status={a.role} />
                  {a.suspended && <Badge tone="bad">Suspended</Badge>}
                </div>
                <div className="ml-auto flex justify-end has-[[role=group]]:w-full">
                  <AccountControls userId={a.id} name={a.full_name || a.email} role={a.role} member={a.is_member} suspended={a.suspended} self={a.id === session.userId} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
