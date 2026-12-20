"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@barkode/shared";
import { supabasePublicEnv } from "@/lib/env";

/** Supabase client for client components, acting as the signed-in staff member. */
export function createClient() {
  const { url, publishableKey } = supabasePublicEnv();
  return createBrowserClient<Database>(url, publishableKey);
}
