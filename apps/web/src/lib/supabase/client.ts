"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@barkode/shared";
import { supabasePublicEnv } from "@/lib/env";

/** Supabase client for client components, acting as the signed-in staff member. */
export function createClient() {
  const { url, publishableKey } = supabasePublicEnv();
  return createBrowserClient<Database>(url, publishableKey);
}

/**
 * For the password-reset page, which reads the link itself. The shared client above would exchange the
 * one-time code on its own as soon as it exists, and the second exchange then fails as "expired".
 */
export function createRecoveryClient() {
  const { url, publishableKey } = supabasePublicEnv();
  return createBrowserClient<Database>(url, publishableKey, { isSingleton: false, auth: { detectSessionInUrl: false } });
}
