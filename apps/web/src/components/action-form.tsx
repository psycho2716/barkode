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
      className={cn("flex flex-col gap-3", className)}
      key={resetOnSuccess && state && "ok" in state ? state.at : undefined}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state && "error" in state && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {state.error}
        </p>
      )}
      {state && "ok" in state && (
        <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
          {state.ok}
        </p>
      )}
    </form>
  );
}
