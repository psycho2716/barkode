"use client";

import { useState, useTransition } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { DeleteButton } from "@/components/delete-button";
import { Button, Select } from "@/components/ui";
import type { ActionResult } from "@/lib/actions";
import { setRole, setSuspended } from "../actions";

type Role = "passenger" | "staff" | "admin";

/** Staff get a role menu and can be removed; passengers aren't the company's to change beyond suspending. */
export function AccountControls({ userId, name, role, member, suspended, self }: { userId: string; name: string; role: Role; member: boolean; suspended: boolean; self: boolean }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult>(null);
  const run = (fn: () => Promise<ActionResult>) => start(async () => setResult(await fn()));
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 has-[[role=group]]:w-full">
      {member && (
        <Select
          aria-label={`Role of ${name}`}
          value={role}
          disabled={pending}
          className="w-36 min-w-36 sm:py-1"
          onChange={(e) => run(() => setRole(userId, e.target.value as Role))}
        >
          <option value="staff">Booth staff</option>
          <option value="admin">Admin</option>
        </Select>
      )}
      {!self && (
        suspended ? (
          <Button variant="secondary" disabled={pending} className="min-h-11 sm:min-h-9" onClick={() => run(() => setSuspended(userId, false))}>
            Reinstate
          </Button>
        ) : (
          <ConfirmButton variant="ghost" className="min-h-11 sm:min-h-9" confirmLabel="Confirm suspend?" onConfirm={() => run(() => setSuspended(userId, true))}>
            Suspend
          </ConfirmButton>
        )
      )}
      {member && !self && (
        <DeleteButton
          compact
          label="Remove"
          verb="Remove from staff"
          action={() => setRole(userId, "passenger")}
          name={name}
          consequence="They lose dashboard access. Their sign-in and the record of tickets they handled stay. You can't add this email back from here."
        />
      )}
      {result && "error" in result && <p role="alert" className="basis-full text-right text-xs text-bad">{result.error}</p>}
      {result && "ok" in result && <p role="status" className="basis-full text-right text-xs text-ok">{result.ok}</p>}
    </div>
  );
}
