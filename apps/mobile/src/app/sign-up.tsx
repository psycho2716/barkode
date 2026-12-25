import { router } from "expo-router";
import { useState } from "react";
import { phMobile } from "@barkode/shared";
import { Button, Card, Field, Notice, Screen, T } from "@/components/ui";
import { errorText, supabase, WEB_URL } from "@/lib/supabase";

export default function SignUp() {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    setError(null);
    const mobile = phMobile.safeParse(phone);
    if (fullName.trim().length < 2) return setError("Enter your full name.");
    if (!mobile.success) return setError("Enter a mobile number like 09171234567.");
    if (password.length < 8) return setError("Use a password of at least 8 characters.");
    setBusy(true);
    const { data, error: e } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim(), phone: mobile.data }, emailRedirectTo: `${WEB_URL}/welcome` },
    });
    setBusy(false);
    if (e) return setError(errorText(e));
    if (!data.session) setSent(true);
  };

  if (sent) {
    return (
      <Screen>
        <Card>
          <T bold size={20}>Check your email</T>
          <Notice tone="success">Open the confirmation link we sent you, then sign in.</Notice>
          <Button title="Back to sign in" onPress={() => router.back()} />
        </Card>
      </Screen>
    );
  }
  return (
    <Screen>
      <T muted>Your account holds your travelers, reservations and QR codes.</T>
      <Field label="Full name" value={fullName} onChangeText={setFullName} autoComplete="name" />
      <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="09171234567" autoComplete="tel" />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry hint="At least 8 characters." autoComplete="new-password" />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button title="Create account" onPress={submit} busy={busy} disabled={!email || !password} />
      <T muted size={12}>
        We keep your personal information private under the Data Privacy Act of 2012 (RA 10173) and use it only for
        ticketing and the trip manifest.
      </T>
    </Screen>
  );
}
