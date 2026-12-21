import { useState } from "react";
import type { Tables } from "@barkode/shared";
import { phMobile } from "@barkode/shared";
import { Button, Card, Field, Notice, Screen, T, Title } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { errorText, supabase } from "@/lib/supabase";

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
    <Screen headerless>
      <Title sub={session?.user.email}>Profile</Title>
      {profile?.suspended ? (
        <Notice tone="danger">Your account is suspended from reserving after {profile.mismatch_count} ID mismatches. Visit or call the ferry office to have it reviewed.</Notice>
      ) : profile && profile.mismatch_count > 0 ? (
        <Notice>{profile.mismatch_count} ID mismatch(es) so far. At 3, reserving is suspended until an admin reviews the account.</Notice>
      ) : null}
      <Field label="Full name" value={fullName} onChangeText={setFullName} />
      <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <Button title="Save" onPress={save} busy={busy} />
      <Card>
        <T bold>Travelers and IDs</T>
        <T muted size={13}>Your own travel details (name, birth date, address) are on the Travelers tab, as the account holder.</T>
      </Card>
      <Button title="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}
