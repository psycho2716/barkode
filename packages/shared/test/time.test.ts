import { describe, expect, it } from "vitest";
import { formatManila, manilaDayRange, manilaLocalToUtcIso } from "../src";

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
