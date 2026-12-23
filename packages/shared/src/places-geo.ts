/**
 * Which city or municipality a position is in, worked out on the device for phones with no geocoder.
 * Imported from "@barkode/shared/places-geo" so the boundaries stay out of bundles that don't need them.
 */
import { PROVINCES, type Place } from "./places";
import { BOUNDARY_ROWS } from "./places-geo-data";

/** A closed outline as x (longitude), y (latitude) pairs in thousandths of a degree. */
type Ring = number[];
interface Town { code: string; rings: Ring[]; box: [number, number, number, number] }

/** Piers and beaches often fall just outside the outlines: take the nearest town within this distance. */
const NEAR_KM = 4;
const KM_PER_UNIT = 0.11132;

function decode(text: string): Ring {
  const ring: Ring = [];
  let i = 0;
  const next = () => {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = text.charCodeAt(i++) - 63;
      result |= (byte & 31) << shift;
      shift += 5;
    } while (byte >= 32);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  for (let x = 0, y = 0; i < text.length; ) ring.push((x += next()), (y += next()));
  return ring;
}

let decoded: Town[] | null = null;
function towns(): Town[] {
  decoded ??= BOUNDARY_ROWS.map(([code, encoded]) => {
    const rings = encoded.map(decode);
    const box: Town["box"] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i += 2) {
        box[0] = Math.min(box[0], ring[i]!);
        box[1] = Math.min(box[1], ring[i + 1]!);
        box[2] = Math.max(box[2], ring[i]!);
        box[3] = Math.max(box[3], ring[i + 1]!);
      }
    }
    return { code, rings, box };
  });
  return decoded;
}

/** Even-odd rule over every ring, so a town that surrounds another doesn't claim its inside. */
function inside(rings: Ring[], x: number, y: number): boolean {
  let within = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const [ax, ay, bx, by] = [ring[j]!, ring[j + 1]!, ring[i]!, ring[i + 1]!];
      if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) within = !within;
    }
  }
  return within;
}

/** Distance in km from (x, y) to the closest edge; `narrow` shrinks longitude at this latitude. */
function distance(rings: Ring[], x: number, y: number, narrow: number): number {
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 2; i < ring.length; i += 2) {
      const ax = (ring[i - 2]! - x) * narrow;
      const ay = ring[i - 1]! - y;
      const dx = (ring[i]! - x) * narrow - ax;
      const dy = ring[i + 1]! - y - ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return best * KM_PER_UNIT;
}

/** The province code comes from our own list, which places some towns differently from the map. */
function placeOf(code: string): Place | null {
  const province = PROVINCES.find((p) => p.municipalities.some((m) => m.code === code));
  return province ? { provinceCode: province.code, municipalityCode: code } : null;
}

export function placeAt(latitude: number, longitude: number): Place | null {
  const x = longitude * 1000;
  const y = latitude * 1000;
  const narrow = Math.cos((latitude * Math.PI) / 180);
  const margin = NEAR_KM / KM_PER_UNIT / narrow;
  const close = towns().filter(({ box }) => x >= box[0] - margin && x <= box[2] + margin && y >= box[1] - margin && y <= box[3] + margin);
  const holding = close.find((town) => inside(town.rings, x, y));
  if (holding) return placeOf(holding.code);
  let nearest: { code: string; km: number } | null = null;
  for (const town of close) {
    const km = distance(town.rings, x, y, narrow);
    if (km <= NEAR_KM && (!nearest || km < nearest.km)) nearest = { code: town.code, km };
  }
  return nearest ? placeOf(nearest.code) : null;
}
