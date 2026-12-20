import { describe, expect, it } from "vitest";
import { MAX_PASSENGERS_PER_RESERVATION, QR_MAX_BYTES, base64UrlDecode, base64UrlEncode, decodeQrPayload, encodeQrPayload, splitQrToken, type QrPayload } from "../src";
import { signQrPayload, verifyQrToken } from "../src/server";

const KEY = "test-key-0123456789-abcdefghijklmnopqrstuvwxyz";
const id = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;

function payload(passengers = 2): QrPayload {
  return {
    v: 1,
    r: id(1),
    t: id(2),
    d: "2026-12-24T00:30:00Z",
    p: Array.from({ length: passengers }, (_, k) => ({
      n: `María Clara Dela Cruz-Santos ${k}`,
      a: "Blk 12 Lot 34, Brgy. San Isidro, Calapan City, Oriental Mindoro",
      g: 30 + k,
      c: "09171234567",
      k: "Tourist",
      x: k === 0 ? "senior" : "regular",
      f: 48_000,
    })),
    s: [{ n: "Motorcycle", q: 1, pl: "ABC 1234", f: 150_000 }],
    T: 48_000 * passengers + 150_000,
    i: 1_766_000_000,
  };
}

describe("base64url", () => {
  it("round-trips every remainder length and matches Node", () => {
    for (let len = 0; len < 20; len++) {
      const bytes = Uint8Array.from({ length: len }, (_, i) => (i * 37 + 11) & 255);
      const enc = base64UrlEncode(bytes);
      expect(enc).toBe(Buffer.from(bytes).toString("base64url"));
      expect(Array.from(base64UrlDecode(enc))).toEqual(Array.from(bytes));
    }
  });
  it("rejects bad characters", () => {
    expect(() => base64UrlDecode("ab+c")).toThrow();
  });
});

describe("QR payload", () => {
  it("round-trips, keeping non-ASCII names", () => {
    const p = payload();
    expect(decodeQrPayload(encodeQrPayload(p))).toEqual(p);
  });
  it("refuses to encode an invalid payload", () => {
    expect(() => encodeQrPayload({ ...payload(), p: [] })).toThrow();
  });
  it("fits a full reservation in one QR code", () => {
    const token = signQrPayload(payload(MAX_PASSENGERS_PER_RESERVATION), KEY);
    expect(token.length).toBeLessThanOrEqual(QR_MAX_BYTES);
  });
});

describe("QR signing", () => {
  it("accepts its own token, with the Enter a scanner types", () => {
    const token = signQrPayload(payload(), KEY);
    expect(token.startsWith("BK1.")).toBe(true);
    expect(token).toMatch(/^[A-Za-z0-9._-]+$/);
    const res = verifyQrToken(`${token}\r\n`, KEY);
    expect(res).toEqual({ ok: true, payload: payload() });
  });
  it("refuses an edited payload", () => {
    const token = signQrPayload(payload(), KEY);
    const split = splitQrToken(token)!;
    const forged = encodeQrPayload({ ...payload(), T: 1 });
    expect(verifyQrToken(`BK1.${forged}.${split.signaturePart}`, KEY)).toEqual({ ok: false, reason: "bad_signature" });
  });
  it("refuses a code signed with another key", () => {
    const token = signQrPayload(payload(), `${KEY}-other`);
    expect(verifyQrToken(token, KEY)).toEqual({ ok: false, reason: "bad_signature" });
  });
  it("refuses malformed input", () => {
    expect(verifyQrToken("hello", KEY)).toEqual({ ok: false, reason: "malformed" });
    expect(verifyQrToken("BK2.abc.def", KEY)).toEqual({ ok: false, reason: "malformed" });
    expect(verifyQrToken("BK1.ab+c.def", KEY)).toEqual({ ok: false, reason: "malformed" });
  });
  it("refuses a short or missing key", () => {
    expect(() => signQrPayload(payload(), "short")).toThrow(/32/);
    expect(() => verifyQrToken("BK1.a.b", "")).toThrow(/32/);
  });
});
