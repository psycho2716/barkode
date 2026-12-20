import { LinkError } from "./link-error";

export const metadata = { title: "Email confirmed · barKode" };

/** Where the sign-up confirmation email lands (emailRedirectTo from the app). */
export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const { for: audience } = await searchParams;
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {/* eslint-disable-next-line @next/next/no-img-element -- small static logo */}
        <img src="/logo.svg" alt="barKode" width={56} height={56} className="mx-auto mb-4 h-14 w-14" />
        <LinkError fallback={audience === "company" ? (
          <>
            <h1 className="text-2xl font-semibold">Your company is registered</h1>
            <p className="mt-3 text-slate-600 dark:text-slate-400">
              Your email is confirmed. Sign in to add your vessels, routes, fares and schedules, then create accounts for your booth staff.
            </p>
            <a href="/login" className="mt-6 inline-flex h-10 items-center rounded-md bg-sea-700 px-4 text-sm font-medium text-white hover:bg-sea-800">Sign in to the dashboard</a>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-semibold">Your email is confirmed</h1>
            <p className="mt-3 text-slate-600 dark:text-slate-400">
              Welcome aboard! Open the <strong>barKode</strong> app on your phone and sign in to reserve ferry tickets.
            </p>
          </>
        )} />
      </div>
    </main>
  );
}
