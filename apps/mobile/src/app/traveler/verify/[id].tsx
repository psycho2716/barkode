import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image } from "react-native";
import { ID_TYPE_LABELS, ID_TYPES, type IdType } from "@barkode/shared";
import { Button, Card, Choice, Loading, Notice, Screen, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { must, useQuery } from "@/lib/hooks";
import { readIdPhoto } from "@/lib/id-scan";
import { errorText, supabase } from "@/lib/supabase";

interface Outcome { result: "verified" | "mismatch" | "retake" | "needs_review"; message: string; changes?: string[]; suspended?: boolean }

export default function VerifyId() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, refreshProfile } = useAuth();
  const { data: traveler, loading } = useQuery(async () => must(await supabase.from("travelers").select("full_name, birth_date").eq("id", id).single()), [id]);
  const [idType, setIdType] = useState<IdType>("philsys");
  const [photo, setPhoto] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = async (camera: boolean) => {
    setError(null);
    setOutcome(null);
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setError(camera ? "Allow camera access to photograph the ID." : "Allow photo access to pick the ID photo.");
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.9, allowsEditing: true };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled && res.assets[0]) setPhoto(res.assets[0].uri);
  };

  const submit = async () => {
    if (!photo || !session) return;
    setError(null);
    try {
      setStep("Reading the ID on your phone…");
      const ctx = ImageManipulator.manipulate(photo);
      ctx.resize({ width: 1600 });
      const rendered = await ctx.renderAsync();
      const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
      const reading = await readIdPhoto(saved.uri);

      setStep("Uploading the photo securely…");
      const path = `${session.user.id}/${id}/${Date.now()}.jpg`;
      const body = await (await fetch(saved.uri)).arrayBuffer();
      const up = await supabase.storage.from("id-photos").upload(path, body, { contentType: "image/jpeg" });
      if (up.error) throw up.error;

      setStep("Checking the details…");
      const { data, error: e } = await supabase.rpc("submit_id_reading", {
        p_traveler_id: id,
        p_id_type: idType,
        p_photo_path: path,
        p_name_on_id: reading.name as string,
        p_birth_date_on_id: reading.birthDate as string,
      });
      if (e) throw e;
      const o = data as unknown as Outcome;
      setOutcome(o);
      if (o.result === "mismatch") await refreshProfile();
      if (o.result === "retake") setPhoto(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setStep(null);
    }
  };

  if (loading && !traveler) return <Loading />;
  return (
    <Screen>
      <T muted>
        Photograph {traveler?.full_name}&apos;s valid ID on a flat surface, in good light, without glare. The name and birth
        date are read on your phone and checked automatically. The photo is stored privately and only booth staff can see it.
      </T>
      <Choice label="ID type" value={idType} onChange={setIdType} options={ID_TYPES.map((t) => ({ value: t, label: ID_TYPE_LABELS[t] }))} />
      {photo ? <Image source={{ uri: photo }} style={{ width: "100%", aspectRatio: 1.6, borderRadius: 10 }} resizeMode="contain" accessibilityLabel="ID photo" /> : null}
      <Button title={photo ? "Retake photo" : "Take a photo of the ID"} variant={photo ? "secondary" : "primary"} onPress={() => pick(true)} />
      <Button title="Choose from gallery" variant="secondary" onPress={() => pick(false)} />
      {photo ? <Button title="Check this ID" onPress={submit} busy={!!step} /> : null}
      {step ? <T muted>{step}</T> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {outcome ? (
        <Card>
          <Notice tone={outcome.result === "verified" ? "success" : outcome.result === "mismatch" ? "danger" : "warning"}>{outcome.message}</Notice>
          {outcome.changes?.map((c) => <T key={c}>• {c}</T>)}
          {outcome.result === "verified" || outcome.result === "mismatch" || outcome.result === "needs_review" ? (
            <Button title="Done" onPress={() => router.back()} />
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}
