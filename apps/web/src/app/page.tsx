const sections = [
  { name: "Admin dashboard", detail: "Routes, vessels, fares, discounts, service rates, schedules and analytics", phase: "Phase 2" },
  { name: "Booth screen", detail: "Scan reservation QR codes, issue and board tickets, enter walk-ins", phase: "Phase 4" },
  { name: "Trip manifests", detail: "Per-trip passenger lists with a print view", phase: "Phase 4" },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">barKode</h1>
        <p className="text-slate-600 dark:text-slate-400">
          Ferry ticketing and passenger boarding with QR codes. This is the ferry company&apos;s dashboard; passengers use
          the Android app.
        </p>
      </header>
      <ul className="flex flex-col gap-3">
        {sections.map((s) => (
          <li key={s.name} className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-medium">{s.name}</h2>
              <span className="text-xs text-slate-500">{s.phase}</span>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{s.detail}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
