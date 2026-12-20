"use client";

import { useState, useTransition } from "react";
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
          className="w-32 py-1"
          onChange={(e) => run(() => setRole(userId, e.target.value as Role))}
        >
          <option value="passenger">Passenger</option>
          <option value="staff">Booth staff</option>
          <option value="admin">Admin</option>
        </Select>
        {!self && (
          <Button variant={suspended ? "secondary" : "ghost"} disabled={pending} className="px-2 py-1" onClick={() => run(() => setSuspended(userId, !suspended))}>
            {suspended ? "Reinstate" : "Suspend"}
          </Button>
        )}
      </div>
      {result && "error" in result && <span className="text-xs text-red-700">{result.error}</span>}
      {result && "ok" in result && <span className="text-xs text-emerald-700">{result.ok}</span>}
    </div>
  );
}
