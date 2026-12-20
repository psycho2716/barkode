"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatPeso } from "@barkode/shared";

// Validated default categorical slots (dataviz reference palette); dark steps swap in via CSS variables.
const vizStyle = `
.viz-root { --series-1: #1f6fa8; --series-2: #e2701b; --surface-1: var(--surface); --text-secondary: var(--muted); --grid: var(--line); }
@media (prefers-color-scheme: dark) {
  .viz-root { --series-1: #4b9ad6; --series-2: #f08a3c; --surface-1: var(--surface); --text-secondary: var(--muted); --grid: var(--line); }
}`;

const axis = { fontSize: 12, fill: "var(--text-secondary)" };
const tooltipStyle = {
  contentStyle: { borderRadius: 8, border: "1px solid var(--grid)", background: "var(--surface-1)", fontSize: 12 },
  cursor: { fill: "var(--grid)", opacity: 0.5 },
};

export function VizStyle() {
  return <style>{vizStyle}</style>;
}

export function DailyRevenueChart({ data }: { data: { day: string; app: number; walk_in: number }[] }) {
  return (
    <div className="viz-root h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="day" tick={axis} tickLine={false} axisLine={false} minTickGap={16} />
          <YAxis tick={axis} tickLine={false} axisLine={false} width={72} tickFormatter={(v: number) => formatPeso(v).replace(/\.00$/, "")} />
          <Tooltip {...tooltipStyle} formatter={(v) => formatPeso(Number(v))} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar isAnimationActive={false} dataKey="app" name="App reservations" stackId="a" fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />
          <Bar isAnimationActive={false} dataKey="walk_in" name="Walk-ins" stackId="a" fill="var(--series-2)" stroke="var(--surface-1)" strokeWidth={2} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SingleBarChart({ data, valueLabel, money = false }: { data: { name: string; value: number }[]; valueLabel: string; money?: boolean }) {
  const fmt = (v: number) => (money ? formatPeso(v) : v.toLocaleString("en-PH"));
  return (
    <div className="viz-root" style={{ height: Math.max(120, data.length * 44 + 40) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 48, left: 8, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke="var(--grid)" />
          <XAxis type="number" tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
          <YAxis type="category" dataKey="name" tick={axis} tickLine={false} axisLine={false} width={170} />
          <Tooltip {...tooltipStyle} formatter={(v) => [fmt(Number(v)), valueLabel]} />
          <Bar isAnimationActive={false} dataKey="value" name={valueLabel} fill="var(--series-1)" radius={[0, 4, 4, 0]} barSize={20}
            label={{ position: "right", fontSize: 12, fill: "var(--text-secondary)", formatter: (v: unknown) => fmt(Number(v)) }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
