/** Result of a form server action, shown by <ActionForm>. `at` makes each success unique so the form resets. */
export type ActionResult = { error: string } | { ok: string; at: number } | null;

export function ok(message: string): ActionResult {
  return { ok: message, at: Date.now() };
}

export function fail(error: unknown): ActionResult {
  if (typeof error === "string") return { error };
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return { error: friendly(error.message) };
  }
  return { error: "Something went wrong. Try again." };
}

function friendly(message: string): string {
  if (/duplicate key/.test(message)) return "That already exists.";
  if (/violates foreign key/.test(message)) return "It is still in use elsewhere, so it can't be removed.";
  if (/row-level security|permission denied/.test(message)) return "You don't have permission to do that.";
  return message;
}

/** Read a trimmed string field; empty becomes null. */
export function str(form: FormData, name: string): string | null {
  const v = form.get(name);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

/** Pesos typed in a form ("380" or "380.50") to integer centavos. */
export function pesosToCentavos(value: string | null): number | null {
  if (value === null || !/^\d+(\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}
