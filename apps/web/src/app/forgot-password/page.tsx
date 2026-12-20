import { ActionForm } from "@/components/action-form";
import { Button, Field, Input } from "@/components/ui";
import { requestReset } from "./actions";

export const metadata = { title: "Forgot password · barKode" };

export default function ForgotPasswordPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-2xl font-semibold">Reset your password</h1>
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <ActionForm action={requestReset}>
            <Field label="Email"><Input name="email" type="email" autoComplete="username" required /></Field>
            <Button type="submit">Email me a reset link</Button>
          </ActionForm>
        </div>
        <p className="mt-4 text-center text-sm"><a href="/login" className="text-sea-700 hover:underline">Back to sign in</a></p>
      </div>
    </main>
  );
}
