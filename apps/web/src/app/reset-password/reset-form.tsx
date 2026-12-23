"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { createRecoveryClient } from "@/lib/supabase/client";

type Stage = "checking" | "ready" | "done" | "invalid";

/**
 * The password-reset email lands here. Links sent from the app carry the session in the URL hash
 * (implicit flow); links sent from the dashboard carry ?code= (PKCE). Either way we start a short
 * recovery session, let the person choose a new password, then sign out.
 */
export function ResetForm() {
  const [stage, setStage] = useState<Stage>("checking");
  const [message, setMessage] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const client = useRef<ReturnType<typeof createRecoveryClient>>(null);

  useEffect(() => {
    // The link works once: don't read it again if React runs this effect twice.
    if (client.current) return;
    const supabase = (client.current = createRecoveryClient());
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const code = new URLSearchParams(window.location.search).get("code");
    (async () => {
      if (hash.get("error_description")) {
        setMessage(hash.get("error_description")!.replace(/\+/g, " "));
        return setStage("invalid");
      }
      const access = hash.get("access_token");
      const refresh = hash.get("refresh_token");
      const { error } = access && refresh
        ? await supabase.auth.setSession({ access_token: access, refresh_token: refresh })
        : code
          ? await supabase.auth.exchangeCodeForSession(code)
          : { error: new Error("missing") };
      window.history.replaceState(null, "", window.location.pathname);
      setStage(error ? "invalid" : "ready");
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setMessage("Use at least 8 characters.");
    if (password !== confirm) return setMessage("The passwords don't match.");
    setBusy(true);
    const supabase = client.current!;
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setMessage(error.message);
    await supabase.auth.signOut();
    setStage("done");
  };

  if (stage === "checking") return <p className="text-sm text-muted">Checking your link…</p>;
  if (stage === "invalid")
    return (
      <p role="alert" className="text-sm text-bad">
        {message ?? "This reset link is invalid or has expired."} Request a new one from the app or the sign-in page, and
        open it in the same browser you asked from.
      </p>
    );
  if (stage === "done")
    return (
      <p role="status" className="text-sm text-ok">
        Your password is updated. Passengers: sign in in the barKode app. Staff: <a className="underline" href="/login">sign in to the dashboard</a>.
      </p>
    );
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label="New password" hint="At least 8 characters.">
        <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </Field>
      <Field label="Confirm new password">
        <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
      </Field>
      {message && <p role="alert" className="text-sm text-bad">{message}</p>}
      <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save new password"}</Button>
    </form>
  );
}
