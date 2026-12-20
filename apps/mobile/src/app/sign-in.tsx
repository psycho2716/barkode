import { Link } from "expo-router";
import { useState } from "react";
import { Image, Text, View } from "react-native";
import { Button, Field, Notice, Screen, T } from "@/components/ui";
import { errorText, supabase, WEB_URL } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function SignIn() {
  const c = useColors();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const forgot = async () => {
    setError(null);
    if (!email.trim()) return setError("Enter your email first, then tap Forgot password.");
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${WEB_URL}/reset-password` });
    if (e && /rate|limit/i.test(e.message)) return setError("Too many requests. Wait a minute and try again.");
    setInfo("If that email has a barKode account, a reset link is on its way. Open it on this phone or any browser.");
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (e) setError(e.message === "Invalid login credentials" ? "Wrong email or password." : e.message === "Email not confirmed" ? "Confirm your email first: open the link we sent you." : errorText(e));
  };

  return (
    <Screen>
      <View style={{ marginTop: 56, marginBottom: 24, gap: 4, alignItems: "flex-start" }}>
        <Image source={require("../../assets/logo.png")} style={{ width: 88, height: 88, marginBottom: 8 }} accessibilityLabel="barKode logo" />
        <T size={40} bold color={c.primary}>barKode</T>
        <T muted>Reserve ferry tickets and board with a QR code.</T>
      </View>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="username" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {info ? <Notice tone="success">{info}</Notice> : null}
      <Button title="Sign in" onPress={submit} busy={busy} disabled={!email || !password} />
      <Link href="/sign-up" style={{ color: c.primary, textAlign: "center", padding: 12, fontWeight: "600" }}>
        New here? Create an account
      </Link>
      <Text onPress={forgot} accessibilityRole="link" style={{ color: c.muted, textAlign: "center", padding: 8 }}>
        Forgot password?
      </Text>
    </Screen>
  );
}
