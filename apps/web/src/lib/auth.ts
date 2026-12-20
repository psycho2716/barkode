import "server-only";
import { redirect } from "next/navigation";
import type { Tables } from "@barkode/shared";
import { createClient } from "@/lib/supabase/server";

export interface Session {
  userId: string;
  email: string | null;
  profile: Tables<"profiles">;
}

/** The signed-in user and their profile, or null. Uses getUser(), which checks the token with Supabase. */
export async function getSession(): Promise<Session | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", data.user.id).single();
  if (!profile) return null;
  return { userId: data.user.id, email: data.user.email ?? null, profile };
}

export async function requireStaff(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.profile.role === "passenger") redirect("/login?error=staff");
  return session;
}

export async function requireAdmin(): Promise<Session> {
  const session = await requireStaff();
  if (session.profile.role !== "admin") redirect("/booth");
  return session;
}
