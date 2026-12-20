/**
 * Reservation QR payload: compact JSON in base64url, signed by the server.
 *
 * Token format: `BK1.<base64url payload>.<base64url HMAC-SHA256>`. Only the characters
 * A-Z a-z 0-9 - _ . appear, so a keyboard-mode USB scanner types it reliably.
 * Signing and verification live in `./server` (Node crypto); this file is safe for the app.
 */
import { z } from "zod";
import { MAX_PASSENGERS_PER_RESERVATION } from "./constants";

export const QR_TOKEN_PREFIX = "BK1";
/** Byte capacity of a version 40 QR code in byte mode at error correction L. */
export const QR_MAX_BYTES = 2953;

/** Short keys keep the code small enough to scan from a phone screen. */
export const qrPayloadSchema = z.object({
  v: z.literal(1),
  /** reservation id */
  r: z.uuid(),
  /** trip id */
  t: z.uuid(),
  /** departure, ISO 8601 UTC */
  d: z.iso.datetime(),
  /** passengers: manifest details per ticket, in ticket order (the booth matches tickets by reservation id) */
  p: z
    .array(
      z.object({
        /** full name */
        n: z.string().min(1).max(120),
        /** address */
        a: z.string().max(300),
        /** age on the day of the trip */
        g: z.number().int().min(0).max(130),
        /** contact number */
        c: z.string().max(20).optional(),
        /** accommodation class name */
        k: z.string().max(40),
        /** discount code */
        x: z.string().max(20),
        /** fare in centavos */
        f: z.number().int().nonnegative(),
      }),
    )
    .min(1)
    .max(MAX_PASSENGERS_PER_RESERVATION),
  /** services */
  s: z
    .array(
      z.object({
        /** service name */
        n: z.string().max(60),
        /** quantity */
        q: z.number().int().positive(),
        /** plate number */
        pl: z.string().max(15).optional(),
        /** unit price in centavos */
        f: z.number().int().nonnegative(),
      }),
    )
    .max(10),
  /** total due in centavos */
  T: z.number().int().nonnegative(),
  /** issued at, Unix seconds */
  i: z.number().int().positive(),
});
export type QrPayload = z.infer<typeof qrPayloadSchema>;

const B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const B64URL_INDEX: Record<string, number> = Object.fromEntries([...B64URL].map((c, i) => [c, i]));

/** base64url without padding; no Buffer or btoa, so it runs the same in Node and React Native. */
export function base64UrlEncode(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    out += B64URL[(n >> 18) & 63]! + B64URL[(n >> 12) & 63]! + B64URL[(n >> 6) & 63]! + B64URL[n & 63]!;
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i]! << 16;
    out += B64URL[(n >> 18) & 63]! + B64URL[(n >> 12) & 63]!;
  } else if (rest === 2) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8);
    out += B64URL[(n >> 18) & 63]! + B64URL[(n >> 12) & 63]! + B64URL[(n >> 6) & 63]!;
  }
  return out;
}

export function base64UrlDecode(text: string): Uint8Array {
  if (text.length % 4 === 1) throw new Error("Invalid base64url length");
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let o = 0;
  let buffer = 0;
  let bits = 0;
  for (const ch of text) {
    const v = B64URL_INDEX[ch];
    if (v === undefined) throw new Error("Invalid base64url character");
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (buffer >> bits) & 0xff;
    }
  }
  return out.subarray(0, o);
}

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });

/** Payload half of the token (validated first, so a bad payload is never signed). */
export function encodeQrPayload(payload: QrPayload): string {
  return base64UrlEncode(utf8Encoder.encode(JSON.stringify(qrPayloadSchema.parse(payload))));
}

export function decodeQrPayload(encoded: string): QrPayload {
  return qrPayloadSchema.parse(JSON.parse(utf8Decoder.decode(base64UrlDecode(encoded))));
}

export interface SplitQrToken {
  /** The signed part: `BK1.<payload>` */
  signedPart: string;
  payloadPart: string;
  signaturePart: string;
}

/** Split a scanned token. Trims the Enter/whitespace that keyboard scanners add. Returns null if malformed. */
export function splitQrToken(raw: string): SplitQrToken | null {
  const token = raw.trim();
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== QR_TOKEN_PREFIX) return null;
  const [, payloadPart, signaturePart] = parts as [string, string, string];
  if (!payloadPart || !signaturePart || !/^[A-Za-z0-9_-]+$/.test(payloadPart + signaturePart)) return null;
  return { signedPart: `${QR_TOKEN_PREFIX}.${payloadPart}`, payloadPart, signaturePart };
}
