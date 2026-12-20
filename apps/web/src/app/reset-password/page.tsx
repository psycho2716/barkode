import { AuthShell } from "@/components/auth-shell";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Set a new password · barKode" };

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Set a new password" description="Use at least 10 characters.">
      <ResetForm />
    </AuthShell>
  );
}
