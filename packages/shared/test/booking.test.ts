import { describe, expect, it } from "vitest";
import { isOpenForReservation } from "../src/booking";

const now = Date.parse("2026-12-23T21:15:00Z");
const trip = (status: string, minutes: number) => ({ status, departs_at: new Date(now + minutes * 60_000).toISOString() });

describe("isOpenForReservation", () => {
  it("stays open while the trip boards, until 30 minutes before", () => {
    expect(isOpenForReservation(trip("boarding", 45), now)).toBe(true);
    expect(isOpenForReservation(trip("scheduled", 31), now)).toBe(true);
  });
  it("closes at 30 minutes", () => {
    expect(isOpenForReservation(trip("scheduled", 30), now)).toBe(false);
    expect(isOpenForReservation(trip("boarding", 29), now)).toBe(false);
  });
  it("is closed for departed, arrived and cancelled trips", () => {
    for (const s of ["departed", "arrived", "cancelled"]) expect(isOpenForReservation(trip(s, 120), now)).toBe(false);
  });
});
