"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { cn, focusRing, Input } from "@/components/ui";

/**
 * A password input with a show/hide button. The label is not wrapped around the two, so the button
 * doesn't become part of the input's name. `action` sits opposite the label.
 */
export function PasswordField({ label, hint, action, className, id, ...props }: Omit<ComponentProps<"input">, "type"> & { label: string; hint?: string; action?: ReactNode }) {
  const [shown, setShown] = useState(false);
  const generated = useId();
  const inputId = id ?? generated;
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="font-medium text-ink">{label}</label>
        {action}
      </div>
      <div className="relative">
        <Input {...props} id={inputId} type={shown ? "text" : "password"} autoCapitalize="none" spellCheck={false} aria-describedby={hint ? `${inputId}-hint` : undefined} className={cn("pr-11", className)} />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={`Show ${label.toLowerCase()}`}
          aria-pressed={shown}
          aria-controls={inputId}
          className={cn("absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center rounded-md text-muted hover:text-ink", focusRing)}
        >
          <Icon aria-hidden className="size-4" />
        </button>
      </div>
      {hint && <span id={`${inputId}-hint`} className="text-xs text-muted">{hint}</span>}
    </div>
  );
}
