"use server";

import { headers } from "next/headers";
import { fail, ok, str, type ActionResult } from "@/lib/actions";
import { createEmailLinkClient } from "@/lib/supabase/server";

export async function requestReset(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const email = str(form, "email");
  if (!email) return fail("Enter your email.");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const supabase = createEmailLinkClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/reset-password` });
  // Same answer whether or not the address has an account, so the form can't be used to probe emails.
  if (error && !/rate|limit/i.test(error.message)) return fail(error);
  if (error) return fail("Too many requests. Wait a minute and try again.");
  return ok("If that email has a barKode account, a reset link is on its way. It expires in an hour.");
}
