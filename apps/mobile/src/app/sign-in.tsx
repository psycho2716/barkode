import { router } from "expo-router";
import { useState } from "react";
import { Image, Text, View } from "react-native";
import { Button, Field, Notice, Screen, TextLink } from "@/components/ui";
import { SeaHeader } from "@/components/sea";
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
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (e) setError(e.message === "Invalid login credentials" ? "Wrong email or password." : e.message === "Email not confirmed" ? "Confirm your email first: open the link we sent you." : errorText(e));
  };

  return (
    <Screen
      noHeader
      header={
        <SeaHeader
          title="Sign in"
          sub="Reserve ferry seats and board with one QR code for your whole group."
          lead={
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 20 }}>
              <Image source={require("../../assets/logo.png")} style={{ width: 48, height: 48, borderRadius: 11, borderWidth: 1, borderColor: "rgba(255,255,255,0.45)" }} accessibilityIgnoresInvertColors />
              <Text style={{ fontFamily: fonts.bold, fontSize: 24, color: c.primaryText, letterSpacing: -0.3 }}>barKode</Text>
            </View>
          }
        />
      }
    >
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="username" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {info ? <Notice tone="success">{info}</Notice> : null}
      <Button title="Sign in" onPress={submit} busy={busy} disabled={!email || !password} />
      <Button title="Create an account" variant="secondary" onPress={() => router.push("/sign-up")} />
      <TextLink title="Forgot password?" muted onPress={forgot} />
    </Screen>
  );
}
