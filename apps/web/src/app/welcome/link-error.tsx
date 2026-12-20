"use client";

import { useSyncExternalStore, type ReactNode } from "react";

/** Supabase puts link errors (expired, already used) in the URL hash. Show them instead of the success text. */
export function LinkError({ fallback }: { fallback: ReactNode }) {
  const hash = useSyncExternalStore(
    () => () => {},
    () => window.location.hash,
    () => "",
  );
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const error = params.get("error_description");
  if (!error) return <>{fallback}</>;
  return (
    <>
      <h2 className="text-lg font-semibold text-bad">This link didn&apos;t work</h2>
      <p className="mt-2 text-ink-2">
        {error.replace(/\+/g, " ")}. Links expire after an hour and work once. Sign in to the app and request a new one.
      </p>
    </>
  );
}
