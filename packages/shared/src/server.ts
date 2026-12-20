/**
 * Server-only helpers (Node crypto). Import from "@barkode/shared/server" in Next.js route handlers,
 * never from the app: the signing key must stay on the server.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { QR_MAX_BYTES, QR_TOKEN_PREFIX, decodeQrPayload, encodeQrPayload, splitQrToken, type QrPayload } from "./qr";

/** The key must be long and random: at least 32 bytes, e.g. `openssl rand -base64 48`. */
function assertKey(secret: string): void {
  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("QR signing key is missing or shorter than 32 characters");
  }
}

function hmac(secret: string, data: string): Buffer {
  return createHmac("sha256", secret).update(data, "utf8").digest();
}

/** Sign a reservation payload into the token shown as the QR code. */
export function signQrPayload(payload: QrPayload, secret: string): string {
  assertKey(secret);
  const signedPart = `${QR_TOKEN_PREFIX}.${encodeQrPayload(payload)}`;
  const token = `${signedPart}.${hmac(secret, signedPart).toString("base64url")}`;
  if (token.length > QR_MAX_BYTES) throw new Error(`QR token is ${token.length} bytes; the limit is ${QR_MAX_BYTES}`);
  return token;
}

export type QrVerifyResult =
  | { ok: true; payload: QrPayload }
  | { ok: false; reason: "malformed" | "bad_signature" | "invalid_payload" };

/**
 * Check a scanned token's signature, then its payload. The caller must still check the reservation's
 * status in the database, so cancelled or already-used codes are refused.
 */
export function verifyQrToken(raw: string, secret: string): QrVerifyResult {
  assertKey(secret);
  const split = splitQrToken(raw);
  if (!split) return { ok: false, reason: "malformed" };
  const expected = hmac(secret, split.signedPart);
  let given: Buffer;
  try {
    given = Buffer.from(split.signaturePart, "base64url");
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: "bad_signature" };
  try {
    return { ok: true, payload: decodeQrPayload(split.payloadPart) };
  } catch {
    return { ok: false, reason: "invalid_payload" };
  }
}
