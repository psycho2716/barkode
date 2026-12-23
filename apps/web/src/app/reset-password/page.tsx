import { AuthShell } from "@/components/auth-shell";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Set a new password · barKode" };

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Set a new password" description="Choose one you don't use anywhere else.">
      <ResetForm />
    </AuthShell>
  );
}
