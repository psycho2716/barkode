import "server-only";
import { redirect } from "next/navigation";
import type { Tables } from "@barkode/shared";
import { createClient } from "@/lib/supabase/server";

export interface Session {
  userId: string;
  email: string | null;
  profile: Tables<"profiles">;
  /** The ferry company a staff member or admin belongs to; null for passengers. */
  company: Tables<"companies"> | null;
}

export interface StaffSession extends Session {
  company: Tables<"companies">;
  companyId: string;
}

/** The signed-in user and their profile, or null. Uses getUser(), which checks the token with Supabase. */
export async function getSession(): Promise<Session | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", data.user.id).single();
  if (!profile) return null;
  const { data: company } = profile.company_id
    ? await supabase.from("companies").select("*").eq("id", profile.company_id).single()
    : { data: null };
  return { userId: data.user.id, email: data.user.email ?? null, profile, company };
}

export async function requireStaff(): Promise<StaffSession> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.profile.role === "passenger" || !session.company) redirect("/login?error=staff");
  return { ...session, company: session.company, companyId: session.company.id };
}

export async function requireAdmin(): Promise<StaffSession> {
  const session = await requireStaff();
  if (session.profile.role !== "admin") redirect("/booth");
  return session;
}
