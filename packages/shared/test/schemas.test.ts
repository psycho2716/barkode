import { describe, expect, it } from "vitest";
import { MAX_PASSENGERS_PER_RESERVATION, phMobile, reservationInput, travelerInput } from "../src";

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;

describe("phMobile", () => {
  it("accepts local and international forms", () => {
    expect(phMobile.parse("0917 123 4567")).toBe("09171234567");
    expect(phMobile.parse("+639171234567")).toBe("+639171234567");
  });
  it("rejects landlines and short numbers", () => {
    expect(phMobile.safeParse("(02) 8123 4567").success).toBe(false);
    expect(phMobile.safeParse("0917123").success).toBe(false);
  });
});

describe("travelerInput", () => {
  it("trims and validates", () => {
    const t = travelerInput.parse({ fullName: "  Juan Dela Cruz ", address: "Calapan City", birthDate: "1990-01-02", contactNumber: "09171234567", discountCode: "senior" });
    expect(t.fullName).toBe("Juan Dela Cruz");
    expect(travelerInput.safeParse({ ...t, birthDate: "01/02/1990" }).success).toBe(false);
  });
});

describe("companyRegistrationInput", () => {
  it("needs a company name, address, admin and a strong password", async () => {
    const { companyRegistrationInput } = await import("../src");
    const ok = { companyName: "Island Ferries Inc.", address: "Pier 1, Calapan City", adminName: "Ana Cruz", email: "ana@island.ph", password: "long-enough-pw" };
    expect(companyRegistrationInput.safeParse(ok).success).toBe(true);
    expect(companyRegistrationInput.safeParse({ ...ok, password: "short" }).success).toBe(false);
    expect(companyRegistrationInput.safeParse({ ...ok, companyName: " " }).success).toBe(false);
  });
});

describe("reservationInput", () => {
  const base = { tripId: uuid(1), passengers: [{ travelerId: uuid(2), classId: uuid(3) }] };
  it("defaults services to none", () => {
    expect(reservationInput.parse(base).services).toEqual([]);
  });
  it("caps passengers", () => {
    const many = Array.from({ length: MAX_PASSENGERS_PER_RESERVATION + 1 }, (_, i) => ({ travelerId: uuid(100 + i), classId: uuid(3) }));
    expect(reservationInput.safeParse({ ...base, passengers: many }).success).toBe(false);
  });
  it("refuses the same traveler twice", () => {
    expect(reservationInput.safeParse({ ...base, passengers: [base.passengers[0], base.passengers[0]] }).success).toBe(false);
  });
});
