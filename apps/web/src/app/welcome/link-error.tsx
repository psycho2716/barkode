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
      <h1 className="text-2xl font-semibold">This link didn&apos;t work</h1>
      <p className="mt-3 text-slate-600 dark:text-slate-400">
        {error.replace(/\+/g, " ")}. Links expire after an hour and work once. Sign in to the app and request a new one.
      </p>
    </>
  );
}
