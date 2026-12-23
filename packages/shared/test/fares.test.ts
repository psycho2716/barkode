import { describe, expect, it } from "vitest";
import { ageOn, applyDiscount, discountIneligibility, fareWithVehicle, formatPeso, freePassengerSlots, manilaDate, quoteFare, reservationTotal, type DiscountRule } from "../src";

const regular: DiscountRule = { code: "regular", percent: 0, requiresId: false, minAge: null, requiredIdType: null };
const senior: DiscountRule = { code: "senior", percent: 20, requiresId: true, minAge: 60, requiredIdType: null };
const student: DiscountRule = { code: "student", percent: 20, requiresId: true, minAge: null, requiredIdType: "school_id" };

describe("manilaDate", () => {
  it("uses Philippine time, not UTC", () => {
    // 16:30 UTC on 31 Dec is 00:30 on 1 Jan in Manila (UTC+8).
    expect(manilaDate(new Date("2026-12-31T16:30:00Z"))).toBe("2027-01-01");
    expect(manilaDate(new Date("2026-12-31T15:59:59Z"))).toBe("2026-12-31");
  });
});

describe("ageOn", () => {
  it("counts whole years on the trip's Manila date", () => {
    expect(ageOn("1966-05-10", new Date("2026-05-09T12:00:00Z"))).toBe(59);
    expect(ageOn("1966-05-10", new Date("2026-05-10T00:00:00+08:00"))).toBe(60);
  });
  it("turns a year older at Manila midnight even when UTC is still the day before", () => {
    expect(ageOn("1966-05-10", new Date("2026-05-09T16:30:00Z"))).toBe(60);
  });
  it("handles 29 February birthdays", () => {
    expect(ageOn("2008-02-29", new Date("2026-02-28T12:00:00+08:00"))).toBe(17);
    expect(ageOn("2008-02-29", new Date("2026-03-01T12:00:00+08:00"))).toBe(18);
  });
  it("rejects bad input", () => {
    expect(() => ageOn("10/05/1966", new Date())).toThrow();
    expect(() => ageOn("2030-01-01", new Date("2026-01-01T00:00:00Z"))).toThrow();
  });
});

describe("applyDiscount", () => {
  it("takes the percent off and rounds half up to the centavo", () => {
    expect(applyDiscount(50_000, 20)).toBe(40_000);
    expect(applyDiscount(33_333, 20)).toBe(26_666); // 266.664 -> 266.66
    expect(applyDiscount(33_335, 20)).toBe(26_668); // exact
    expect(applyDiscount(12_345, 12.5)).toBe(10_802); // 10801.875 -> 10802
    expect(applyDiscount(10_000, 0)).toBe(10_000);
    expect(applyDiscount(10_000, 100)).toBe(0);
  });
  it("rejects out-of-range input", () => {
    expect(() => applyDiscount(-1, 20)).toThrow(RangeError);
    expect(() => applyDiscount(100.5, 20)).toThrow(RangeError);
    expect(() => applyDiscount(100, 101)).toThrow(RangeError);
  });
});

describe("discount eligibility", () => {
  it("always allows the regular fare", () => {
    expect(discountIneligibility({ rule: regular, idStatus: "pending", verifiedIdType: null, age: 30 })).toBeNull();
  });
  it("needs a verified ID", () => {
    expect(discountIneligibility({ rule: senior, idStatus: "pending", verifiedIdType: null, age: 70 })).toMatch(/not verified/);
    expect(discountIneligibility({ rule: senior, idStatus: "verified", verifiedIdType: null, age: 70 })).toMatch(/not verified/);
    // After a mismatch the details come from the ID, so ID-supported discounts still apply.
    expect(discountIneligibility({ rule: senior, idStatus: "mismatch", verifiedIdType: "philsys", age: 70 })).toBeNull();
  });
  it("gives the senior fare from 60 with any valid ID", () => {
    expect(discountIneligibility({ rule: senior, idStatus: "verified", verifiedIdType: "philsys", age: 60 })).toBeNull();
    expect(discountIneligibility({ rule: senior, idStatus: "verified", verifiedIdType: "philsys", age: 59 })).toMatch(/at least 60/);
  });
  it("needs the matching ID type for the student fare", () => {
    expect(discountIneligibility({ rule: student, idStatus: "verified", verifiedIdType: "school_id", age: 19 })).toBeNull();
    expect(discountIneligibility({ rule: student, idStatus: "verified", verifiedIdType: "philsys", age: 19 })).toMatch(/school id/);
  });
});

describe("quoteFare", () => {
  it("applies an eligible discount", () => {
    expect(quoteFare(60_000, { rule: senior, idStatus: "verified", verifiedIdType: "umid", age: 65 })).toEqual({
      fareCentavos: 48_000,
      appliedDiscountCode: "senior",
      droppedReason: null,
    });
  });
  it("falls back to the regular fare and says why", () => {
    const q = quoteFare(60_000, { rule: senior, idStatus: "verified", verifiedIdType: "umid", age: 45 });
    expect(q.fareCentavos).toBe(60_000);
    expect(q.appliedDiscountCode).toBe("regular");
    expect(q.droppedReason).toMatch(/60/);
  });
});

describe("reservationTotal", () => {
  it("adds fares and services", () => {
    expect(reservationTotal([48_000, 60_000], [{ unitPriceCentavos: 150_000, quantity: 1 }])).toBe(258_000);
    expect(reservationTotal([], [])).toBe(0);
  });
  it("rejects bad lines", () => {
    expect(() => reservationTotal([1.5], [])).toThrow();
    expect(() => reservationTotal([], [{ unitPriceCentavos: 100, quantity: 0 }])).toThrow();
  });
});

describe("formatPeso", () => {
  it("formats centavos as pesos", () => {
    expect(formatPeso(123_450)).toMatch(/1,234\.50/);
  });
});

describe("free places with a vehicle", () => {
  it("adds up each vehicle's places", () => {
    expect(freePassengerSlots([{ freePassengers: 1, quantity: 2 }, { freePassengers: 2, quantity: 1 }])).toBe(4);
    expect(freePassengerSlots([{ freePassengers: 0, quantity: 5 }])).toBe(0);
  });
  it("is free in the cheapest class and costs the difference on an upgrade", () => {
    expect(fareWithVehicle(40000, 40000, 0)).toBe(0);
    expect(fareWithVehicle(60000, 40000, 0)).toBe(20000);
    expect(fareWithVehicle(48000, 40000, 20)).toBe(16000);
  });
});
