import { describe, expect, it } from "vitest";
import { compareWithId, namesMatch, normalizeName } from "../src";

describe("normalizeName", () => {
  it("strips accents and punctuation", () => {
    expect(normalizeName("  Peña-Cruz,  Ma. ")).toBe("PENA CRUZ MA");
  });
});

describe("namesMatch", () => {
  it("ignores order, case, punctuation and middle initials", () => {
    expect(namesMatch("Juan P. Dela Cruz", "DELA CRUZ, JUAN PEREZ")).toBe(true);
    expect(namesMatch("juan dela cruz", "JUAN DELA CRUZ")).toBe(true);
    expect(namesMatch("Jose Rizal Jr.", "RIZAL, JOSE")).toBe(true);
    expect(namesMatch("Maria Peña", "MARIA PENA")).toBe(true);
  });
  it("flags different people", () => {
    expect(namesMatch("Juan Dela Cruz", "PEDRO DELA CRUZ")).toBe(false);
    expect(namesMatch("Juan", "JUAN DELA CRUZ")).toBe(false);
    expect(namesMatch("", "JUAN")).toBe(false);
    expect(namesMatch("Maria Clara", "SANTOS, MARIA CLARA")).toBe(false);
    expect(namesMatch("Juan X. Dela Cruz", "DELA CRUZ, JUAN PEREZ")).toBe(false);
  });
});

describe("compareWithId", () => {
  it("checks name and birth date separately", () => {
    expect(compareWithId({ fullName: "Juan Dela Cruz", birthDate: "1990-01-02" }, { name: "JUAN DELA CRUZ", birthDate: "1990-02-01" })).toEqual({
      nameMatches: true,
      birthDateMatches: false,
    });
  });
});
