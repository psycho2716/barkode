"use client";

import { useActionState, type ReactNode } from "react";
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
  return (
    <form
      action={formAction}
      className={cn("flex flex-col gap-4", className)}
      key={resetOnSuccess && state && "ok" in state ? state.at : undefined}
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
