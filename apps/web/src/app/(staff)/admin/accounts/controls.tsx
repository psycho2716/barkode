"use client";

import { useState, useTransition } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { Button, Select } from "@/components/ui";
import type { ActionResult } from "@/lib/actions";
import { setRole, setSuspended } from "../actions";

type Role = "passenger" | "staff" | "admin";

export function AccountControls({ userId, role, suspended, self }: { userId: string; role: Role; suspended: boolean; self: boolean }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult>(null);
  const run = (fn: () => Promise<ActionResult>) => start(async () => setResult(await fn()));
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <Select
          aria-label="Role"
          defaultValue={role}
          disabled={pending}
          className="w-36 min-w-36 py-1"
          onChange={(e) => run(() => setRole(userId, e.target.value as Role))}
        >
          <option value="passenger">Passenger</option>
          <option value="staff">Booth staff</option>
          <option value="admin">Admin</option>
        </Select>
        {!self && (
          suspended ? (
            <Button variant="secondary" disabled={pending} className="px-2 py-1" onClick={() => run(() => setSuspended(userId, false))}>
              Reinstate
            </Button>
          ) : (
            <ConfirmButton variant="ghost" className="px-2 py-1" confirmLabel="Confirm suspend?" onConfirm={() => run(() => setSuspended(userId, true))}>
              Suspend
            </ConfirmButton>
          )
        )}
      </div>
      {result && "error" in result && <span className="text-xs text-red-700">{result.error}</span>}
      {result && "ok" in result && <span className="text-xs text-emerald-700">{result.ok}</span>}
    </div>
  );
}
