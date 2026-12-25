import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { DISCOUNT_CODES, DISCOUNT_LABELS, formatDateTyping, travelerInput, type DiscountCode, type Tables } from "@barkode/shared";
import { useConfirm } from "@/components/confirm";
import { Button, Card, Choice, Field, Loading, Notice, Screen, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@/lib/hooks";
import { errorText, supabase } from "@/lib/supabase";

export default function TravelerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const { data, loading } = useQuery(async () => {
    const [traveler, holder, checks] = await Promise.all([
      isNew ? Promise.resolve({ data: null, error: null }) : supabase.from("travelers").select("*").eq("id", id).single(),
      supabase.from("travelers").select("id").eq("is_account_holder", true).maybeSingle(),
      isNew ? Promise.resolve({ data: [], error: null }) : supabase.from("id_verifications").select("id").eq("traveler_id", id).order("created_at", { ascending: false }).limit(1),
    ]);
    return { traveler: traveler.data, hasHolder: !!holder.data, hasPhoto: (checks.data ?? []).length > 0 };
  }, [id]);

  if (loading && !data) return <Loading />;
  if (!data) return <Loading />;
  return <TravelerForm key={id} id={id} isNew={isNew} data={data} />;
}

type Loaded = {
  traveler: Tables<"travelers"> | null;
  hasHolder: boolean;
  hasPhoto: boolean;
};

function TravelerForm({ id, isNew, data }: { id: string; isNew: boolean; data: Loaded }) {
  const { session, profile } = useAuth();
  const first = isNew && !data.hasHolder;
  const [form, setForm] = useState({
    fullName: data.traveler?.full_name ?? (first ? profile?.full_name ?? "" : ""),
    address: data.traveler?.address ?? "",
    birthDate: data.traveler?.birth_date ?? "",
    contactNumber: data.traveler?.contact_number ?? (first ? profile?.phone ?? "" : ""),
    discountCode: (data.traveler?.discount_code ?? "regular") as DiscountCode,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const confirm = useConfirm();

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
      discount_code: parsed.data.discountCode,
    };
    const res = isNew
      ? await supabase.from("travelers").insert({ ...row, account_id: session!.user.id, is_account_holder: !data.hasHolder }).select("id").single()
      : await supabase.from("travelers").update(row).eq("id", id).select("id").single();
    setBusy(false);
    if (res.error) return setMessage(errorText(res.error));
    // Only a discount needs an ID photo.
    if (isNew && row.discount_code !== "regular") router.replace({ pathname: "/traveler/verify/[id]", params: { id: res.data.id } });
    else if (isNew) router.back();
    else setMessage("Saved. Upcoming unpaid reservations and their QR codes were updated.");
  };

  const remove = () =>
    confirm.ask({
      title: "Remove this traveler?",
      message: "Past reservations keep their tickets.",
      yes: "Remove",
      no: "Keep",
      onYes: async () => {
        const { error } = await supabase.from("travelers").delete().eq("id", id);
        if (error) setMessage(errorText(error));
        else router.back();
      },
    });

  const t = data.traveler;
  return (
    <Screen>
      <Stack.Screen options={{ title: isNew ? "Add a traveler" : t?.full_name ?? "Traveler" }} />
      {t ? (
        <Card>
          <T bold>ID photo</T>
          <T muted size={13}>{data.hasPhoto ? "Added. Staff look at it when you pay." : "Not added yet. Bring your ID to the booth."}</T>
          <Button title={data.hasPhoto ? "Replace the ID photo" : "Add ID photo"} variant={data.hasPhoto ? "secondary" : "primary"} onPress={() => router.push({ pathname: "/traveler/verify/[id]", params: { id: t.id } })} />
        </Card>
      ) : null}
      <Field label="Full name" value={form.fullName} onChangeText={(v) => setForm({ ...form, fullName: v })} error={errors.fullName} hint="As printed on the ID." autoComplete="name" />
      <Field label="Birth date" value={form.birthDate} onChangeText={(v) => setForm({ ...form, birthDate: formatDateTyping(v) })} error={errors.birthDate} placeholder="YYYY-MM-DD" hint="Type the digits, e.g. 19900115; the dashes are added for you." keyboardType="number-pad" maxLength={10} />
      <Field label="Address" value={form.address} onChangeText={(v) => setForm({ ...form, address: v })} error={errors.address} />
      <Field label="Mobile number" value={form.contactNumber} onChangeText={(v) => setForm({ ...form, contactNumber: v })} error={errors.contactNumber} keyboardType="phone-pad" placeholder="09171234567" />
      <Choice
        label="Fare type"
        value={form.discountCode}
        onChange={(v) => setForm({ ...form, discountCode: v })}
        options={DISCOUNT_CODES.map((code) => ({ value: code, label: DISCOUNT_LABELS[code] }))}
      />
      <T muted size={13}>Each ferry company sets its discount (usually 20%). Staff check your ID when you pay: a school ID for students, a PWD ID for PWDs, any valid ID for seniors (age 60+). Without a valid one you pay the regular fare.</T>
      {message ? <Notice tone={/Saved/.test(message) ? "success" : "danger"}>{message}</Notice> : null}
      <Button title={isNew ? (form.discountCode === "regular" ? "Save" : "Save and add ID photo") : "Save changes"} onPress={save} busy={busy} />
      {!isNew && !t?.is_account_holder ? <Button title="Remove traveler" variant="danger" onPress={remove} /> : null}
      {confirm.sheet}
    </Screen>
  );
}
