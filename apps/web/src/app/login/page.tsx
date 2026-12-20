import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { AuthShell } from "@/components/auth-shell";
import { Button, Field, Input } from "@/components/ui";
import { signIn } from "./actions";

export const metadata = { title: "Sign in · barKode" };

const link = "font-medium text-brand-ink underline-offset-4 hover:underline";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return (
    <AuthShell
      title="Sign in"
      description="For ferry company admins and booth staff."
      footer={
        <div className="flex flex-col gap-2">
          <p>Run a ferry line? <Link href="/register" className={link}>Register your company</Link></p>
          <p className="text-muted">Booth staff accounts are created by their company&rsquo;s admin. Passengers use the barKode Android app.</p>
        </div>
      }
    >
      {error === "staff" && (
        <p role="alert" className="mb-4 rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">This dashboard is for ferry staff. Passengers use the Android app.</p>
      )}
      <ActionForm action={signIn} resetOnSuccess={false}>
        <Field label="Email">
          <Input name="email" type="email" autoComplete="username" spellCheck={false} required />
        </Field>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between text-sm">
            <label htmlFor="password" className="font-medium text-ink">Password</label>
            <Link href="/forgot-password" className={`text-xs ${link}`}>Forgot password?</Link>
          </div>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        <Button type="submit" className="mt-1 w-full">Sign in</Button>
      </ActionForm>
    </AuthShell>
  );
}
