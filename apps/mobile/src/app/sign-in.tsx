import { Link } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Button, Field, Notice, Screen, T } from "@/components/ui";
import { errorText, supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function SignIn() {
  const c = useColors();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (e) setError(e.message === "Invalid login credentials" ? "Wrong email or password." : e.message === "Email not confirmed" ? "Confirm your email first: open the link we sent you." : errorText(e));
  };

  return (
    <Screen>
      <View style={{ marginTop: 72, marginBottom: 24, gap: 4 }}>
        <T size={40} bold color={c.primary}>barKode</T>
        <T muted>Reserve ferry tickets and board with a QR code.</T>
      </View>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="username" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button title="Sign in" onPress={submit} busy={busy} disabled={!email || !password} />
      <Link href="/sign-up" style={{ color: c.primary, textAlign: "center", padding: 12, fontWeight: "600" }}>
        New here? Create an account
      </Link>
    </Screen>
  );
}
