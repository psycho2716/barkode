import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { AuthShell } from "@/components/auth-shell";
import { Button, Field, Input } from "@/components/ui";
import { requestReset } from "./actions";

export const metadata = { title: "Forgot password · barKode" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      description="We'll email you a link to choose a new one. It works for one hour."
      footer={<Link href="/login" className="font-medium text-brand-ink underline-offset-4 hover:underline">Back to sign in</Link>}
    >
      <ActionForm action={requestReset}>
        <Field label="Email"><Input name="email" type="email" autoComplete="username" spellCheck={false} required /></Field>
        <Button type="submit" className="w-full">Email me a reset link</Button>
      </ActionForm>
    </AuthShell>
  );
}
