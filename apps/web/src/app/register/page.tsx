import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Button, Field, Input } from "@/components/ui";
import { registerCompany } from "./actions";

export const metadata = { title: "Register your ferry company · barKode" };

export default function RegisterPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl">
        <div className="mb-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static logo */}
          <img src="/logo.svg" alt="" width={48} height={48} className="mx-auto mb-3 h-12 w-12" />
          <h1 className="text-2xl font-semibold tracking-tight">Register your ferry company</h1>
          <p className="mt-1 text-sm text-slate-500">
            Sell tickets in the barKode app, check passengers in by QR and keep digital manifests.
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <ActionForm action={registerCompany} resetOnSuccess={false}>
            <fieldset className="flex flex-col gap-4">
              <legend className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">Company</legend>
              <Field label="Company name"><Input name="company_name" autoComplete="organization" required minLength={2} maxLength={120} /></Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Registration number" hint="SEC, DTI or MARINA number. Optional.">
                  <Input name="registration_no" maxLength={80} />
                </Field>
                <Field label="Office phone" hint="Optional.">
                  <Input name="company_phone" type="tel" autoComplete="tel" maxLength={30} />
                </Field>
              </div>
              <Field label="Office address"><Input name="address" autoComplete="street-address" required minLength={5} maxLength={300} /></Field>
            </fieldset>
            <fieldset className="mt-2 flex flex-col gap-4 border-t border-slate-200 pt-4 dark:border-slate-800">
              <legend className="sr-only">Your admin account</legend>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Your admin account</p>
              <Field label="Your full name"><Input name="admin_name" autoComplete="name" required minLength={2} /></Field>
              <Field label="Work email" hint="Also the company's contact email."><Input name="email" type="email" autoComplete="email" required /></Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Password" hint="At least 10 characters.">
                  <Input name="password" type="password" autoComplete="new-password" required minLength={10} />
                </Field>
                <Field label="Confirm password">
                  <Input name="confirm_password" type="password" autoComplete="new-password" required minLength={10} />
                </Field>
              </div>
            </fieldset>
            <Button type="submit">Register company</Button>
          </ActionForm>
        </div>
        <p className="mt-4 text-center text-sm text-slate-600 dark:text-slate-400">
          Already registered? <Link href="/login" className="text-sea-700 hover:underline dark:text-sea-100">Sign in</Link>
        </p>
      </div>
    </main>
  );
}
