import { Link } from "expo-router";
import { useState } from "react";
import { Image, Keyboard, Text, View } from "react-native";
import { Button, Field, Notice, Screen, T } from "@/components/ui";
import { errorText, supabase, WEB_URL } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";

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
    if (busy || !email.trim() || !password) return;
    Keyboard.dismiss();
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (e) setError(e.message === "Invalid login credentials" ? "Wrong email or password." : e.message === "Email not confirmed" ? "Confirm your email first: open the link we sent you." : errorText(e));
  };

  return (
    <Screen headerless>
      <View style={{ marginTop: 24, marginBottom: 20, gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Image source={require("../../assets/logo.png")} style={{ width: 40, height: 40 }} accessibilityIgnoresInvertColors />
          <Text style={{ fontFamily: fonts.semibold, fontSize: 22, color: c.text, letterSpacing: -0.3 }} accessibilityRole="header">
            bar<Text style={{ color: c.link }}>Kode</Text>
          </Text>
        </View>
        <View style={{ gap: 4 }}>
          <T size={26} bold>Sign in</T>
          <T muted>Reserve ferry seats and board with one QR code for your whole group.</T>
        </View>
      </View>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="username" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {info ? <Notice tone="success">{info}</Notice> : null}
      <Button title="Sign in" onPress={submit} busy={busy} disabled={!email || !password} />
      <Link href="/sign-up" style={{ color: c.link, textAlign: "center", padding: 12, fontFamily: fonts.semibold, fontSize: 15 }}>
        New here? Create an account
      </Link>
      <Text onPress={forgot} accessibilityRole="link" style={{ color: c.muted, textAlign: "center", padding: 8, fontFamily: fonts.regular }}>
        Forgot password?
      </Text>
    </Screen>
  );
}
