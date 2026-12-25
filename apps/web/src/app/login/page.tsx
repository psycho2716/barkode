import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { AuthShell } from "@/components/auth-shell";
import { Button, Field, Input } from "@/components/ui";
import { PasswordField } from "@/components/password-field";
import { signIn } from "./actions";

export const metadata = { title: "Sign in · barKode" };

const link = "font-medium text-brand-ink underline-offset-4 hover:underline";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return (
    <AuthShell
      title="Sign in"
      description="Welcome back. Sign in to continue."
      footer={
        <div className="flex flex-col gap-2">
          <p>Run a ferry line? <Link href="/register" className={link}>Register your company</Link></p>
          <p className="text-muted">Travelling soon? Reserve your seat in the barKode app.</p>
        </div>
      }
    >
      {error === "staff" && (
        <p role="alert" className="mb-4 rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">That account can&rsquo;t be used here. Sign in with the barKode app instead.</p>
      )}
      <ActionForm action={signIn} resetOnSuccess={false}>
        <Field label="Email">
          <Input name="email" type="email" autoComplete="username" spellCheck={false} required />
        </Field>
        <PasswordField
          label="Password"
          action={<Link href="/forgot-password" className={`text-xs ${link}`}>Forgot password?</Link>}
          name="password"
          autoComplete="current-password"
          required
        />
        <Button type="submit" className="mt-1 w-full">Sign in</Button>
      </ActionForm>
    </AuthShell>
  );
}
