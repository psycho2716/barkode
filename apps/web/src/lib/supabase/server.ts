import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@barkode/shared";
import { supabasePublicEnv, supabaseSecretKey } from "@/lib/env";

/** Supabase client for server components, route handlers and server actions, acting as the signed-in user. */
export async function createClient() {
  const { url, publishableKey } = supabasePublicEnv();
  const cookieStore = await cookies();
  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a server component, where cookies are read-only; the proxy refreshes the session.
        }
      },
    },
  });
}

/**
 * For emails whose link must work wherever it is opened, such as password reset. No PKCE: the code
 * verifier lives in one browser's cookies, and a second request (even a refused one) removes it.
 */
export function createEmailLinkClient() {
  const { url, publishableKey } = supabasePublicEnv();
  return createPlainClient<Database>(url, publishableKey, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Service client that bypasses RLS. Only for creating staff accounts (Auth admin API); every caller must
 * check the signed-in user is an admin first. Returns null when SUPABASE_SECRET_KEY isn't set.
 */
export function createServiceClient() {
  const key = supabaseSecretKey();
  if (!key) return null;
  return createPlainClient<Database>(supabasePublicEnv().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
