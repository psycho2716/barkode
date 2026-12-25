import { describe, expect, it } from "vitest";
import { delayNote, staffNote } from "../src/sailing";

const trip = { status: "boarding", departs_at: "2026-12-25T06:00:00Z", original_departs_at: null };
const at = (iso: string) => new Date(iso).getTime();

describe("delayNote", () => {
  it("names the announced time", () => {
    expect(delayNote({ ...trip, original_departs_at: "2026-12-25T04:00:00Z" })).toMatch(/^Delayed, was 12:00.PM$/);
  });
  it("adds the date when the delay crosses midnight in Manila", () => {
    expect(delayNote({ ...trip, original_departs_at: "2026-12-24T14:00:00Z" })).toContain("Dec 24");
  });
  it("says nothing when on time or cancelled", () => {
    expect(delayNote(trip)).toBeNull();
    expect(delayNote({ ...trip, status: "cancelled", original_departs_at: "2026-12-25T04:00:00Z" })).toBeNull();
  });
});

describe("staffNote", () => {
  it("asks for a departure once the time has passed", () => {
    expect(staffNote(trip, at("2026-12-25T05:59:00Z"))).toBeNull();
    expect(staffNote(trip, at("2026-12-25T06:00:00Z"))).toBe("Confirm departure");
  });
  it("says when the clock closed a sailing", () => {
    expect(staffNote({ ...trip, status: "departed" }, 0)).toBe("Departure not confirmed");
    expect(staffNote({ ...trip, status: "arrived", arrived_at: null }, 0)).toBe("Arrival not confirmed");
    expect(staffNote({ ...trip, status: "arrived", arrived_at: null }, at("2026-12-28T06:00:00Z"))).toBeNull();
  });
});
