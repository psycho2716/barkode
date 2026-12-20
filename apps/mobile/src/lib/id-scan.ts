import { readIdText, type IdTextReading } from "@barkode/shared";

/**
 * Read text off an ID photo with Google ML Kit, on the phone. ML Kit is a native module, so it works in the
 * APK / development build but not in Expo Go; there we return nulls, which the server treats as unreadable
 * (retake, then staff review), so the flow still works end to end.
 */
export async function readIdPhoto(uri: string): Promise<IdTextReading & { ocrAvailable: boolean }> {
  let recognize: ((uri: string) => Promise<{ text: string }>) | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@react-native-ml-kit/text-recognition");
    recognize = (mod.default ?? mod).recognize;
  } catch {
    recognize = null;
  }
  if (!recognize) return { name: null, birthDate: null, ocrAvailable: false };
  try {
    const result = await recognize(uri);
    return { ...readIdText(result.text ?? ""), ocrAvailable: true };
  } catch {
    return { name: null, birthDate: null, ocrAvailable: true };
  }
}
