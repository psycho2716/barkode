import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { LinkError } from "./link-error";

export const metadata = { title: "Email confirmed · barKode" };

/** Where the sign-up confirmation email lands (emailRedirectTo from the app). */
export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const { for: audience } = await searchParams;
  return (
    <AuthShell title={audience === "company" ? "Your company is registered" : "Your email is confirmed"}>
        <LinkError fallback={audience === "company" ? (
          <>
            <p className="text-ink-2">
              Your email is confirmed. Sign in to add your vessels, routes, fares and schedules, then create accounts for your booth staff.
            </p>
            <Link href="/login" className="mt-6 inline-flex min-h-9 items-center rounded-md bg-brand px-4 text-sm font-medium text-on-brand hover:bg-brand-hover">Sign in to the dashboard</Link>
          </>
        ) : (
          <>
            <p className="text-ink-2">
              Welcome aboard! Open the <strong>barKode</strong> app on your phone and sign in to reserve ferry tickets.
            </p>
          </>
        )} />
    </AuthShell>
  );
}
