import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@barkode/shared";

export const E2E_PASSWORD = "barkode-test-Passw0rd!";
export const users = {
  admin: "barkode-test-admin@example.com",
  staff: "barkode-test-staff@example.com",
  passenger: "barkode-test-passenger@example.com",
} as const;

export function env() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secret = process.env.E2E_SUPABASE_SECRET_KEY;
  if (!url || !publishable || !secret) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and E2E_SUPABASE_SECRET_KEY (local stack values).");
  }
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1"].includes(host) && process.env.E2E_ALLOW_REMOTE !== "1") {
    throw new Error(`Refusing to create test accounts on ${host}. E2E tests run against a local Supabase stack.`);
  }
  return { url, publishable, secret };
}

export function serviceClient(): SupabaseClient<Database> {
  const { url, secret } = env();
  return createClient<Database>(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function signedInClient(email: string): Promise<SupabaseClient<Database>> {
  const { url, publishable } = env();
  const client = createClient<Database>(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email, password: E2E_PASSWORD });
  if (error) throw error;
  return client;
}
