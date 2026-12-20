import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { formatDateTyping, travelerInput } from "@barkode/shared";
import { Button, Card, Choice, Field, Loading, Notice, Screen, Status, T } from "@/components/ui";
import type { Tables } from "@barkode/shared";
import { useAuth } from "@/lib/auth";
import { must, useQuery } from "@/lib/hooks";
import { errorText, supabase } from "@/lib/supabase";

export default function TravelerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const { data, loading } = useQuery(async () => {
    const [discounts, traveler, holder, checks] = await Promise.all([
      supabase.from("discount_types").select("id, name, code, percent").order("sort_order"),
      isNew ? Promise.resolve({ data: null, error: null }) : supabase.from("travelers").select("*").eq("id", id).single(),
      supabase.from("travelers").select("id").eq("is_account_holder", true).maybeSingle(),
      isNew ? Promise.resolve({ data: [], error: null }) : supabase.from("id_verifications").select("result, reason, created_at").eq("traveler_id", id).order("created_at", { ascending: false }).limit(1),
    ]);
    return { discounts: must(discounts), traveler: traveler.data, hasHolder: !!holder.data, lastCheck: (checks.data ?? [])[0] ?? null };
  }, [id]);

  if (loading && !data) return <Loading />;
  if (!data) return <Loading />;
  return <TravelerForm key={id} id={id} isNew={isNew} data={data} />;
}

type Loaded = {
  discounts: { id: string; name: string; code: string; percent: number }[];
  traveler: Tables<"travelers"> | null;
  hasHolder: boolean;
  lastCheck: { result: string; reason: string | null; created_at: string } | null;
};

function TravelerForm({ id, isNew, data }: { id: string; isNew: boolean; data: Loaded }) {
  const { session, profile } = useAuth();
  const first = isNew && !data.hasHolder;
  const [form, setForm] = useState({
    fullName: data.traveler?.full_name ?? (first ? profile?.full_name ?? "" : ""),
    address: data.traveler?.address ?? "",
    birthDate: data.traveler?.birth_date ?? "",
    contactNumber: data.traveler?.contact_number ?? (first ? profile?.phone ?? "" : ""),
    discountTypeId: data.traveler?.discount_type_id ?? data.discounts.find((d) => d.code === "regular")?.id ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const save = async () => {
    setMessage(null);
    const parsed = travelerInput.safeParse(form);
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const i of parsed.error.issues) e[String(i.path[0])] ??= i.path[0] === "birthDate" ? "Use YYYY-MM-DD, e.g. 1990-01-15" : i.message;
      return setErrors(e);
    }
    setErrors({});
    setBusy(true);
    const row = {
      full_name: parsed.data.fullName,
      address: parsed.data.address,
      birth_date: parsed.data.birthDate,
      contact_number: parsed.data.contactNumber,
      discount_type_id: parsed.data.discountTypeId,
    };
    const res = isNew
      ? await supabase.from("travelers").insert({ ...row, account_id: session!.user.id, is_account_holder: !data.hasHolder }).select("id").single()
      : await supabase.from("travelers").update(row).eq("id", id).select("id, id_status").single();
    setBusy(false);
    if (res.error) return setMessage(errorText(res.error));
    if (isNew) router.replace({ pathname: "/traveler/verify/[id]", params: { id: res.data.id } });
    else {
      const nameOrDateChanged = data.traveler && (data.traveler.full_name !== row.full_name || data.traveler.birth_date !== row.birth_date);
      setMessage(nameOrDateChanged && data.traveler?.id_status !== "pending"
        ? "Saved. Because the name or birth date changed, verify the ID again; the regular fare applies until then."
        : "Saved. Upcoming unpaid reservations and their QR codes were updated.");
    }
  };

  const remove = () =>
    Alert.alert("Remove this traveler?", "Past reservations keep their tickets.", [
      { text: "Keep", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: async () => {
        const { error } = await supabase.from("travelers").delete().eq("id", id);
        if (error) Alert.alert("Couldn't remove", errorText(error));
        else router.back();
      } },
    ]);

  const t = data.traveler;
  return (
    <Screen>
      <Stack.Screen options={{ title: isNew ? "Add a traveler" : t?.full_name ?? "Traveler" }} />
      {t ? (
        <Card>
          <T bold>ID check</T>
          <Status status={t.id_status} />
          {data.lastCheck?.reason ? <T muted size={13}>{data.lastCheck.reason}</T> : null}
          {data.lastCheck?.result === "needs_review" ? <T muted size={13}>Booth staff are checking this ID.</T> : null}
          <Button title={t.id_status === "pending" ? "Verify ID" : "Verify with a new ID photo"} variant={t.id_status === "pending" ? "primary" : "secondary"} onPress={() => router.push({ pathname: "/traveler/verify/[id]", params: { id: t.id } })} />
        </Card>
      ) : null}
      <Field label="Full name" value={form.fullName} onChangeText={(v) => setForm({ ...form, fullName: v })} error={errors.fullName} hint="As printed on the ID." autoComplete="name" />
      <Field label="Birth date" value={form.birthDate} onChangeText={(v) => setForm({ ...form, birthDate: formatDateTyping(v) })} error={errors.birthDate} placeholder="YYYY-MM-DD" hint="Type the digits, e.g. 19900115; the dashes are added for you." keyboardType="number-pad" maxLength={10} />
      <Field label="Address" value={form.address} onChangeText={(v) => setForm({ ...form, address: v })} error={errors.address} />
      <Field label="Mobile number" value={form.contactNumber} onChangeText={(v) => setForm({ ...form, contactNumber: v })} error={errors.contactNumber} keyboardType="phone-pad" placeholder="09171234567" />
      <Choice
        label="Fare type"
        value={form.discountTypeId}
        onChange={(v) => setForm({ ...form, discountTypeId: v })}
        options={(data.discounts ?? []).map((d) => ({ value: d.id, label: d.percent > 0 ? `${d.name} −${d.percent}%` : d.name }))}
      />
      <T muted size={13}>Discounts need a verified ID: a school ID for students, a PWD ID for PWDs, and any valid ID showing age 60+ for seniors.</T>
      {message ? <Notice tone={/Saved/.test(message) ? "success" : "danger"}>{message}</Notice> : null}
      <Button title={isNew ? "Save and verify ID" : "Save changes"} onPress={save} busy={busy} />
      {!isNew && !t?.is_account_holder ? <Button title="Remove traveler" variant="secondary" onPress={remove} /> : null}
    </Screen>
  );
}
