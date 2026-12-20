"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { Button } from "@/components/ui";

/**
 * A submit button for destructive actions: the first click arms it ("Confirm …?"), a second click within
 * 5 seconds submits the surrounding form. Nothing happens on a single mis-tap.
 */
export function ConfirmButton({
  children,
  confirmLabel,
  variant = "danger",
  className,
  onConfirm,
}: {
  children: React.ReactNode;
  confirmLabel: string;
  variant?: ComponentProps<typeof Button>["variant"];
  className?: string;
  /** For buttons outside a form: called on the confirming click. */
  onConfirm?: () => void;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      type={armed && !onConfirm ? "submit" : "button"}
      variant={armed ? "danger" : variant}
      className={className}
      aria-live="polite"
      onClick={(e) => {
        if (!armed) {
          e.preventDefault();
          setArmed(true);
          return;
        }
        if (onConfirm) {
          setArmed(false);
          onConfirm();
        }
      }}
    >
      {armed ? confirmLabel : children}
    </Button>
  );
}
