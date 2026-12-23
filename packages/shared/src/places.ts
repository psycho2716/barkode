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

/** The fields of a phone's reverse-geocoded address that say where it is. */
export interface GeocodedAddress {
  region?: string | null;
  subregion?: string | null;
  city?: string | null;
  district?: string | null;
  /** The whole address line, used when the separate fields don't settle it. */
  formattedAddress?: string | null;
}

/**
 * The place a phone's reverse geocoder describes. The province comes only from the region or subregion and
 * the town only from the city (the district when there's no city), so a province or barangay that shares a
 * town's name can't win. Returns null unless exactly one town fits: the passenger then chooses.
 */
export function matchPlace(address: GeocodedAddress): Place | null {
  return matchFields(address) ?? matchLine(address.formattedAddress);
}

/**
 * "…, Calapan City, 5200 Oriental Mindoro, Philippines": the last part naming a province, then the nearest
 * part before it naming one of that province's towns.
 */
function matchLine(line: string | null | undefined): Place | null {
  const parts = (line ?? "").split(",").map((p) => p.replace(/\b\d{4}\b/g, "").trim()).filter(Boolean);
  for (let i = parts.length - 1; i > 0; i--) {
    const area = PROVINCE_ALIASES[normalize(parts[i]!)] ?? normalize(parts[i]!);
    if (!PROVINCES.some((p) => normalize(p.name) === area)) continue;
    for (let j = i - 1; j >= 0; j--) {
      const place = matchFields({ region: parts[i], city: parts[j] });
      if (place) return place;
    }
  }
  return null;
}

function matchFields(address: GeocodedAddress): Place | null {
  const key = (n: string) => PROVINCE_ALIASES[normalize(n)] ?? normalize(n);
  const areas = [address.region, address.subregion].filter((n): n is string => !!n).map(key);
  const town = address.city || address.district;
  if (!town) return null;
  const exact = town.toLowerCase().replace(/^city of (.*)$/, "$1 city");
  const found: { place: Place; exact: boolean }[] = [];
  for (const p of PROVINCES.filter((x) => areas.includes(normalize(x.name)))) {
    for (const m of p.municipalities) {
      if (normalize(m.name) === normalize(town)) {
        found.push({ place: { provinceCode: p.code, municipalityCode: m.code }, exact: m.name.toLowerCase() === exact });
      }
    }
  }
  const best = found.filter((f) => f.exact);
  if (best.length === 1) return best[0]!.place;
  return found.length === 1 ? found[0]!.place : null;
}
