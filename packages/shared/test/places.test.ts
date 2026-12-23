import { describe, expect, it } from "vitest";
import { matchPlace, placeNames, PROVINCES } from "../src/places";

const named = (region: string, subregion: string, city: string) => {
  const p = matchPlace({ region, subregion, city });
  return p && placeNames(p);
};

describe("matchPlace", () => {
  it("matches however the phone words it", () => {
    expect(named("MIMAROPA", "Oriental Mindoro", "Calapan")).toEqual({ province: "Oriental Mindoro", municipality: "Calapan City" });
    expect(named("MIMAROPA", "Oriental Mindoro", "City of Calapan")?.municipality).toBe("Calapan City");
    expect(named("Calabarzon", "Batangas", "Batangas City")?.municipality).toBe("Batangas City");
    expect(named("Sorsogon", "", "Matnog")?.municipality).toBe("Matnog");
    expect(named("National Capital Region", "", "Makati")?.province).toBe("Metro Manila");
  });
  it("is not fooled by a province that shares a town's name", () => {
    expect(named("Eastern Visayas", "Leyte", "Ormoc")?.municipality).toBe("Ormoc City");
    expect(named("Calabarzon", "Quezon", "Lucena")?.municipality).toBe("Lucena City");
  });
  it("falls back to the full address line when the fields don't say", () => {
    const line = (formattedAddress: string) => {
      const p = matchPlace({ region: "Mimaropa", formattedAddress });
      return p && placeNames(p)?.municipality;
    };
    expect(line("JP Rizal St, Calapan City, 5200 Oriental Mindoro, Philippines")).toBe("Calapan City");
    expect(line("Real St, Ormoc City, 6541 Leyte, Philippines")).toBe("Ormoc City");
    expect(line("Oriental Mindoro, Philippines")).toBeNull();
  });
  it("never guesses", () => {
    expect(matchPlace({ region: "Calabarzon", subregion: "Batangas" })).toBeNull();
    expect(matchPlace({ city: "San Jose" })).toBeNull();
    expect(matchPlace({ region: "Nowhere", city: "Atlantis" })).toBeNull();
    expect(matchPlace({})).toBeNull();
  });
  it("covers the whole country once", () => {
    const codes = PROVINCES.flatMap((p) => p.municipalities.map((m) => m.code));
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.length).toBeGreaterThan(1600);
  });
});
