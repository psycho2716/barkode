import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image } from "react-native";
import { ID_TYPE_LABELS, ID_TYPES, type IdType } from "@barkode/shared";
import { Button, Card, Choice, Loading, Notice, Screen, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useColors } from "@/lib/theme";
import { must, useQuery } from "@/lib/hooks";
import { errorText, supabase } from "@/lib/supabase";

interface Outcome { message: string }

export default function VerifyId() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const { data: traveler, loading } = useQuery(async () => must(await supabase.from("travelers").select("full_name").eq("id", id).single()), [id]);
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
      setStep("Preparing the photo…");
      const ctx = ImageManipulator.manipulate(photo);
      ctx.resize({ width: 1600 });
      const rendered = await ctx.renderAsync();
      const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });

      setStep("Uploading the photo securely…");
      const path = `${session.user.id}/${id}/${Date.now()}.jpg`;
      const body = await (await fetch(saved.uri)).arrayBuffer();
      const up = await supabase.storage.from("id-photos").upload(path, body, { contentType: "image/jpeg" });
      if (up.error) throw up.error;

      setStep("Saving…");
      const { data, error: e } = await supabase.rpc("submit_id_reading", {
        p_traveler_id: id,
        p_id_type: idType,
        p_photo_path: path,
        // Nothing is read off the photo; staff look at it when you pay.
        p_name_on_id: null as unknown as string,
        p_birth_date_on_id: null as unknown as string,
      });
      if (e) throw e;
      setOutcome(data as unknown as Outcome);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setStep(null);
    }
  };

  if (loading && !traveler) return <Loading />;
  return (
    <Screen>
      <Card style={{ backgroundColor: c.sand, borderColor: c.sandEdge }}>
      <T>
        Photograph {traveler?.full_name}&apos;s valid ID in good light, without glare. Booth staff look at it when you pay; if it
        isn&apos;t valid, you pay the regular fare. The photo is stored privately.
      </T>
      </Card>
      <Choice label="ID type" value={idType} onChange={setIdType} options={ID_TYPES.map((t) => ({ value: t, label: ID_TYPE_LABELS[t] }))} />
      {photo ? <Image source={{ uri: photo }} style={{ width: "100%", aspectRatio: 1.6, borderRadius: 16 }} resizeMode="contain" accessibilityLabel="ID photo" /> : null}
      <Button title={photo ? "Retake photo" : "Take a photo of the ID"} variant={photo ? "secondary" : "primary"} onPress={() => pick(true)} />
      <Button title="Choose from gallery" variant="secondary" onPress={() => pick(false)} />
      {photo ? <Button title="Save this photo" onPress={submit} busy={!!step} /> : null}
      {step ? <T muted>{step}</T> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {outcome ? (
        <Card>
          <Notice tone="success">{outcome.message}</Notice>
          <Button title="Done" onPress={() => router.back()} />
        </Card>
      ) : null}
    </Screen>
  );
}
