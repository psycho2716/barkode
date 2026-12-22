import { describe, expect, it } from "vitest";
import { formatManila, manilaDayRange, manilaGreeting, manilaHour, manilaLocalToUtcIso } from "../src";

describe("Manila time", () => {
  it("converts wall-clock time to UTC", () => {
    expect(manilaLocalToUtcIso("2026-12-24", "06:00")).toBe("2026-12-23T22:00:00.000Z");
    expect(() => manilaLocalToUtcIso("24/12/2026", "06:00")).toThrow();
  });
  it("gives a day's UTC range", () => {
    expect(manilaDayRange("2026-12-24")).toEqual({ from: "2026-12-23T16:00:00.000Z", to: "2026-12-24T16:00:00.000Z" });
  });
  it("formats in Manila time", () => {
    expect(formatManila("2026-12-23T22:00:00Z", "time")).toMatch(/6:00/);
  });
});

describe("formatDateTyping", () => {
  it("inserts dashes as digits are typed", async () => {
    const { formatDateTyping } = await import("../src");
    expect(formatDateTyping("1990")).toBe("1990");
    expect(formatDateTyping("19900")).toBe("1990-0");
    expect(formatDateTyping("199001")).toBe("1990-01");
    expect(formatDateTyping("19900115")).toBe("1990-01-15");
    expect(formatDateTyping("1990-01-15")).toBe("1990-01-15");
    expect(formatDateTyping("1990011599")).toBe("1990-01-15");
  });
});

describe("manilaGreeting", () => {
  it("uses Manila time, UTC+8", () => {
    expect(manilaHour(new Date("2026-12-22T23:30:00Z"))).toBe(7);
    expect(manilaGreeting(new Date("2026-12-22T23:30:00Z"))).toBe("Good morning");
    expect(manilaGreeting(new Date("2026-12-22T05:00:00Z"))).toBe("Good afternoon");
    expect(manilaGreeting(new Date("2026-12-22T10:00:00Z"))).toBe("Good evening");
  });
});
