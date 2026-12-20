/** Public Supabase settings. Throws with a clear message instead of failing deep inside a client. */
export function supabasePublicEnv(): { url: string; publishableKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see apps/web/.env.example)");
  }
  return { url, publishableKey };
}

/** Server-only: the QR signing key. Never import this from a client component. */
export function qrSigningKey(): string {
  const key = process.env.QR_SIGNING_KEY;
  if (!key || key.length < 32) throw new Error("Set QR_SIGNING_KEY (at least 32 characters; see apps/web/.env.example)");
  return key;
}
