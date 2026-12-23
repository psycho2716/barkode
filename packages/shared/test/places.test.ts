import { describe, expect, it } from "vitest";
import { matchPlace, placeNames, PROVINCES } from "../src/places";

const named = (...names: string[]) => {
  const p = matchPlace(names);
  return p && placeNames(p);
};

describe("matchPlace", () => {
  it("matches however the phone words it", () => {
    expect(named("Oriental Mindoro", "Calapan")).toEqual({ province: "Oriental Mindoro", municipality: "Calapan City" });
    expect(named("MIMAROPA", "Oriental Mindoro", "City of Calapan")).toEqual({ province: "Oriental Mindoro", municipality: "Calapan City" });
    expect(named("Calabarzon", "Batangas", "Batangas City")).toEqual({ province: "Batangas", municipality: "Batangas City" });
    expect(named("Sorsogon", "Matnog")?.municipality).toBe("Matnog");
    expect(named("National Capital Region", "Makati")?.province).toBe("Metro Manila");
  });
  it("never guesses", () => {
    expect(matchPlace(["San Jose"])).toBeNull();
    expect(matchPlace(["Batangas"])?.municipalityCode).toBeDefined();
    expect(matchPlace(["Nowhere", "Atlantis"])).toBeNull();
    expect(matchPlace([])).toBeNull();
  });
  it("covers the whole country once", () => {
    const codes = PROVINCES.flatMap((p) => p.municipalities.map((m) => m.code));
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.length).toBeGreaterThan(1600);
  });
});
