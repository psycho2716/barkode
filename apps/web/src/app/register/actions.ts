"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { branchInput, companyRegistrationInput } from "@barkode/shared";
import { placeNames } from "@barkode/shared/places";
import { fail, ok, str, type ActionResult } from "@/lib/actions";
import { createClient } from "@/lib/supabase/server";

/** Register a ferry company: creates the company and its first admin account in one sign-up. */
export async function registerCompany(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = companyRegistrationInput.safeParse({
    companyName: str(form, "company_name") ?? "",
    registrationNo: str(form, "registration_no") ?? undefined,
    companyPhone: str(form, "company_phone") ?? undefined,
    address: str(form, "address") ?? "",
    adminName: str(form, "admin_name") ?? "",
    email: str(form, "email") ?? "",
    password: (form.get("password") as string | null) ?? "",
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form.");
  const input = parsed.data;
  if (form.get("password") !== form.get("confirm_password")) return fail("The passwords don't match.");

  const place = branchInput.pick({ provinceCode: true, municipalityCode: true, zipCode: true }).safeParse({
    provinceCode: str(form, "province_code") ?? "",
    municipalityCode: str(form, "municipality_code") ?? "",
    zipCode: str(form, "zip_code") ?? "",
  });
  if (!place.success) return fail(place.error.issues[0]?.message ?? "Check the form.");
  const names = placeNames(place.data);
  if (!names) return fail("Choose the province, then the city or municipality.");

  const supabase = await createClient();
  const { data: available } = await supabase.rpc("company_name_available", { p_name: input.companyName });
  if (available === false) return fail(`A company named "${input.companyName}" is already registered.`);

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo: `${origin}/welcome?for=company`,
      data: {
        full_name: input.adminName,
        company: {
          name: input.companyName,
          registration_no: input.registrationNo ?? null,
          contact_phone: input.companyPhone ?? null,
          address: input.address,
          province_code: place.data.provinceCode,
          province: names.province,
          municipality_code: place.data.municipalityCode,
          municipality: names.municipality,
          zip_code: place.data.zipCode,
        },
      },
    },
  });
  if (error) {
    if (/database error/i.test(error.message)) return fail("That company name was just taken. Try another.");
    if (/rate|limit/i.test(error.message)) return fail("Too many sign-ups. Wait a minute and try again.");
    return fail(error);
  }
  // With email confirmation off (local development) the admin is signed in at once.
  if (data.session) redirect("/admin");
  return ok(`Almost done. We sent a confirmation link to ${input.email}. Open it, then sign in to set up your routes and vessels.`);
}
