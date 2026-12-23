import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { AuthShell } from "@/components/auth-shell";
import { PlacePicker } from "@/components/place-picker";
import { Button, Field, Input } from "@/components/ui";
import { registerCompany } from "./actions";

export const metadata = { title: "Register your ferry company · barKode" };

export default function RegisterPage() {
  return (
    <AuthShell
      wide
      title="Register your ferry company"
      description="Create your company and its admin account. You can add vessels, routes, fares and booth staff right after."
      footer={<p>Already registered? <Link href="/login" className="font-medium text-brand-ink underline-offset-4 hover:underline">Sign in</Link></p>}
    >
      <ActionForm action={registerCompany} resetOnSuccess={false}>
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-3 text-xs font-medium tracking-wider text-muted uppercase">Company</legend>
          <Field label="Company name"><Input name="company_name" autoComplete="organization" required minLength={2} maxLength={120} /></Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Registration number" hint="SEC, DTI or MARINA. Optional.">
              <Input name="registration_no" maxLength={80} spellCheck={false} />
            </Field>
            <Field label="Office phone" hint="Optional.">
              <Input name="company_phone" type="tel" autoComplete="tel" maxLength={30} />
            </Field>
          </div>
          <Field label="Office address" hint="Street and barangay."><Input name="address" autoComplete="street-address" required minLength={5} maxLength={300} /></Field>
          <PlacePicker />
          <Field label="ZIP code"><Input name="zip_code" inputMode="numeric" autoComplete="postal-code" pattern="\d{4}" maxLength={4} required className="w-32" /></Field>
        </fieldset>
        <fieldset className="mt-4 flex flex-col gap-4 border-t border-line pt-6">
          <legend className="sr-only">Your admin account</legend>
          <p aria-hidden className="-mt-1 mb-0 text-xs font-medium tracking-wider text-muted uppercase">Your admin account</p>
          <Field label="Your full name"><Input name="admin_name" autoComplete="name" required minLength={2} /></Field>
          <Field label="Work email" hint="Also the company's contact email."><Input name="email" type="email" autoComplete="email" spellCheck={false} required /></Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Password" hint="At least 10 characters.">
              <Input name="password" type="password" autoComplete="new-password" required minLength={10} />
            </Field>
            <Field label="Confirm password">
              <Input name="confirm_password" type="password" autoComplete="new-password" required minLength={10} />
            </Field>
          </div>
        </fieldset>
        <Button type="submit" className="mt-2 w-full sm:w-auto sm:self-start">Register company</Button>
      </ActionForm>
    </AuthShell>
  );
}
