import * as Updates from "expo-updates";
import { useState } from "react";
import type { Tables } from "@barkode/shared";
import { phMobile } from "@barkode/shared";
import { Button, Card, Field, Notice, Screen, T } from "@/components/ui";
import { SeaHeader } from "@/components/sea";
import { useAuth } from "@/lib/auth";
import { errorText, supabase } from "@/lib/supabase";

// Which JavaScript is running, so a screenshot shows whether an over-the-air update arrived.
const version = Updates.updateId && !Updates.isEmbeddedLaunch
  ? `Update ${Updates.updateId.slice(0, 8)} · ${Updates.createdAt?.toISOString().slice(0, 16).replace("T", " ")} UTC`
  : "Built-in version (no update applied)";

export default function Profile() {
  const { profile } = useAuth();
  return <ProfileForm key={profile?.updated_at ?? "none"} profile={profile} />;
}

function ProfileForm({ profile }: { profile: Tables<"profiles"> | null }) {
  const { session, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const mobile = phMobile.safeParse(phone);
    if (!mobile.success) return setMessage({ tone: "danger", text: "Enter a mobile number like 09171234567." });
    setBusy(true);
    const { error } = await supabase.from("profiles").update({ full_name: fullName.trim(), phone: mobile.data }).eq("id", session!.user.id);
    setBusy(false);
    setMessage(error ? { tone: "danger", text: errorText(error) } : { tone: "success", text: "Saved." });
    await refreshProfile();
  };

  return (
    <Screen noHeader header={<SeaHeader title="Profile" sub={session?.user.email} />}>
      {profile?.suspended ? (
        <Notice tone="danger">Your account is suspended from reserving. Visit or call the ferry office to have it reviewed.</Notice>
      ) : null}
      <Card>
        <Field label="Full name" value={fullName} onChangeText={setFullName} />
        <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
        <Button title="Save" onPress={save} busy={busy} />
      </Card>
      <Card>
        <T bold>Travelers and IDs</T>
        <T muted size={13}>Your own travel details (name, birth date, address) are on the Travelers tab, as the account holder.</T>
      </Card>
      <Button title="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
      <T muted size={12}>{version}</T>
    </Screen>
  );
}
