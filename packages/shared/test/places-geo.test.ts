import { describe, expect, it } from "vitest";
import { placeNames } from "../src/places";
import { placeAt } from "../src/places-geo";

const at = (latitude: number, longitude: number) => {
  const p = placeAt(latitude, longitude);
  return p && placeNames(p);
};

describe("placeAt", () => {
  it("names the town around a position", () => {
    expect(at(13.7565, 121.0583)).toEqual({ province: "Batangas", municipality: "Batangas City" });
    expect(at(12.5751, 122.2708)).toEqual({ province: "Romblon", municipality: "Romblon" });
    expect(at(12.5689, 122.1314)).toEqual({ province: "Romblon", municipality: "San Agustin" });
    expect(at(12.4837, 122.5147)).toEqual({ province: "Romblon", municipality: "Magdiwang" });
  });
  it("uses our province list where the map differs", () => {
    expect(at(14.5547, 121.0244)).toEqual({ province: "Metro Manila", municipality: "Makati City" });
    expect(at(6.7042, 121.9714)).toEqual({ province: "Basilan", municipality: "Isabela City" });
  });
  it("takes the nearest town just offshore, and none far out at sea", () => {
    expect(at(13.75, 121.035)?.province).toBe("Batangas");
    expect(at(15, 130)).toBeNull();
  });
});
