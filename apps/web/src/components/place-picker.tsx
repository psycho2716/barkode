"use client";

import { useState } from "react";
import { PROVINCES } from "@barkode/shared/places";
import { Field, Select } from "@/components/ui";

/** Province, then city or municipality, from the official list so passengers' locations match exactly. */
export function PlacePicker({ provinceCode = "", municipalityCode = "" }: { provinceCode?: string; municipalityCode?: string }) {
  const [province, setProvince] = useState(provinceCode);
  const [town, setTown] = useState(municipalityCode);
  const towns = PROVINCES.find((p) => p.code === province)?.municipalities ?? [];
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="Province">
        <Select name="province_code" required value={province} onChange={(e) => { setProvince(e.target.value); setTown(""); }}>
          <option value="">Choose a province…</option>
          {PROVINCES.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
        </Select>
      </Field>
      <Field label="City / Municipality">
        <Select name="municipality_code" required value={town} onChange={(e) => setTown(e.target.value)} disabled={!province}>
          <option value="">{province ? "Choose one…" : "Choose the province first"}</option>
          {towns.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}
        </Select>
      </Field>
    </div>
  );
}
