/** Public Supabase settings. Throws with a clear message instead of failing deep inside a client. */
export function supabasePublicEnv(): { url: string; publishableKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see apps/web/.env.example)");
  }
  return { url, publishableKey };
}

/** Server-only: the Supabase secret key, or null when it isn't configured. */
export function supabaseSecretKey(): string | null {
  return process.env.SUPABASE_SECRET_KEY || null;
}
