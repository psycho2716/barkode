"use client";

import { startTransition, useActionState, useState, type ReactNode } from "react";
import { cn } from "@/components/ui";
import type { ActionResult } from "@/lib/actions";

/** A form bound to a server action that returns { error } or { ok }, showing the message under it. */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = true,
}: {
  action: (prev: ActionResult, formData: FormData) => Promise<ActionResult>;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  // The last success, which empties the form. A later refusal must not change it, or the form empties again.
  const [savedAt, setSavedAt] = useState<number>();
  if (state && "ok" in state && state.at !== savedAt) setSavedAt(state.at);
  return (
    <form
      action={formAction}
      // Sent by hand: React empties a form after its action, even one that was refused.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(data));
      }}
      className={cn("flex flex-col gap-4", className)}
      key={resetOnSuccess ? savedAt : undefined}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state && "error" in state && (
        <p role="alert" className="rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">
          {state.error}
        </p>
      )}
      {state && "ok" in state && (
        <p role="status" className="rounded-md bg-ok-soft px-3 py-2 text-sm text-ok">
          {state.ok}
        </p>
      )}
    </form>
  );
}
