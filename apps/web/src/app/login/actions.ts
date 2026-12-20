"use server";

import { redirect } from "next/navigation";
import { fail, str, type ActionResult } from "@/lib/actions";
import { createClient } from "@/lib/supabase/server";

export async function signIn(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const email = str(form, "email");
  const password = str(form, "password");
  if (!email || !password) return fail("Enter your email and password.");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return fail(error.message === "Invalid login credentials" ? "Wrong email or password." : error);
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
  if (!profile || profile.role === "passenger") {
    await supabase.auth.signOut();
    return fail("This dashboard is for ferry staff. Passengers use the barKode Android app.");
  }
  redirect(profile.role === "admin" ? "/admin" : "/booth");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
