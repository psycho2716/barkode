/**
 * Provinces and municipalities for branch addresses and the passenger's location. Imported from
 * "@barkode/shared/places" so the list stays out of bundles that don't need it.
 */
import { PLACE_ROWS } from "./places-data";

export interface Municipality { code: string; name: string }
export interface Province { code: string; name: string; municipalities: Municipality[] }

export const PROVINCES: readonly Province[] = PLACE_ROWS.map(([code, name, towns]) => ({
  code,
  name,
  municipalities: towns.map(([c, n]) => ({ code: c!, name: n! })),
}));

export interface Place { provinceCode: string; municipalityCode: string }

export function placeNames(place: { provinceCode: string; municipalityCode: string }): { province: string; municipality: string } | null {
  const province = PROVINCES.find((p) => p.code === place.provinceCode);
  const municipality = province?.municipalities.find((m) => m.code === place.municipalityCode);
  return province && municipality ? { province: province.name, municipality: municipality.name } : null;
}

/** "City of Calapan", "Calapan City" and "calapan" compare equal. */
function normalize(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/\b(city of|municipality of|province of|city|province)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const PROVINCE_ALIASES: Record<string, string> = { "national capital region": "metro manila", ncr: "metro manila" };

/**
 * The place a phone's reverse geocoder describes. Phones differ in which field holds what, so every name is
 * tried: first the province, then a municipality inside it. Returns null unless exactly one fits.
 */
export function matchPlace(names: readonly (string | null | undefined)[]): Place | null {
  const wanted = names.filter((n): n is string => !!n).map((n) => ({ raw: n.toLowerCase(), key: PROVINCE_ALIASES[normalize(n)] ?? normalize(n) }));
  const provinces = PROVINCES.filter((p) => wanted.some((w) => w.key === normalize(p.name)));
  const found: { place: Place; exact: boolean }[] = [];
  for (const p of provinces.length ? provinces : PROVINCES) {
    for (const m of p.municipalities) {
      const key = normalize(m.name);
      if (wanted.some((w) => w.key === key)) {
        found.push({ place: { provinceCode: p.code, municipalityCode: m.code }, exact: wanted.some((w) => w.raw === m.name.toLowerCase()) });
      }
    }
  }
  // "Batangas" is both a province and (normalised) "Batangas City": the other names decide.
  const exact = found.filter((f) => f.exact);
  if (exact.length === 1) return exact[0]!.place;
  return found.length === 1 ? found[0]!.place : null;
}
