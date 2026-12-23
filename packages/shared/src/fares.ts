/**
 * Fare, discount and age rules. Money is always integer centavos (₱1 = 100) so sums never drift.
 * The database copy (private.quote_ticket and friends) is authoritative; keep the two in step.
 */
import { DISPLAY_TIME_ZONE, SENIOR_MIN_AGE, type IdType } from "./constants";

export interface DiscountRule {
  code: string;
  /** Percent off the base fare, 0 to 100. */
  percent: number;
  requiresId: boolean;
  /** Minimum age on the day of the trip (e.g. 60 for seniors), or null. */
  minAge: number | null;
  /** ID type the traveler must have verified to get this discount (e.g. school_id), or null for any valid ID. */
  requiredIdType: IdType | null;
}

/** Calendar date (YYYY-MM-DD) of an instant in Philippine time. */
export function manilaDate(instant: Date): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DISPLAY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

function parseIsoDate(date: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Expected a YYYY-MM-DD date, got "${date}"`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

/**
 * Age in whole years on the Philippine calendar day of `onInstant` (the trip's departure).
 * A person born on 29 February turns a year older on 1 March in non-leap years.
 */
export function ageOn(birthDate: string, onInstant: Date): number {
  const b = parseIsoDate(birthDate);
  const t = parseIsoDate(manilaDate(onInstant));
  let age = t.y - b.y;
  if (t.m < b.m || (t.m === b.m && t.d < b.d)) age -= 1;
  if (age < 0) throw new Error("Birth date is after the trip date");
  return age;
}

export interface DiscountEligibilityInput {
  rule: DiscountRule;
  /** Age on the day of the trip, from the ID's birth date. */
  age: number;
}

/** Why a requested discount was not applied, or null when it applies. Staff check the ID itself at the booth. */
export function discountIneligibility({ rule, age }: DiscountEligibilityInput): string | null {
  if (rule.percent > 0 && rule.minAge !== null && age < rule.minAge) return `Must be at least ${rule.minAge} on the day of the trip`;
  return null;
}

/** Base fare less the discount percent, rounded to the nearest centavo (half up). */
export function applyDiscount(baseFareCentavos: number, percent: number): number {
  assertCentavos(baseFareCentavos);
  if (!(percent >= 0 && percent <= 100)) throw new RangeError(`Discount percent out of range: ${percent}`);
  // Work in hundredths of a percent to keep the arithmetic in integers.
  const basisPoints = Math.round(percent * 100);
  return Math.floor((baseFareCentavos * (10_000 - basisPoints) + 5_000) / 10_000);
}

export interface FareQuote {
  fareCentavos: number;
  /** Discount code actually applied: the requested one, or the regular fare when not eligible. */
  appliedDiscountCode: string;
  /** Set when the requested discount was dropped. */
  droppedReason: string | null;
}

/** Fare for one traveler: the requested discount when eligible, otherwise the regular fare. */
export function quoteFare(
  baseFareCentavos: number,
  requested: DiscountEligibilityInput,
  regularCode = "regular",
): FareQuote {
  const reason = discountIneligibility(requested);
  if (reason === null) {
    return {
      fareCentavos: applyDiscount(baseFareCentavos, requested.rule.percent),
      appliedDiscountCode: requested.rule.code,
      droppedReason: null,
    };
  }
  return { fareCentavos: baseFareCentavos, appliedDiscountCode: regularCode, droppedReason: reason };
}

export interface ServiceLine {
  unitPriceCentavos: number;
  quantity: number;
}

/** How many passengers ride free: each vehicle's free places times its quantity. */
export function freePassengerSlots(vehicles: readonly { freePassengers: number; quantity: number }[]): number {
  return vehicles.reduce((n, v) => n + v.freePassengers * v.quantity, 0);
}

/**
 * Which passengers (positions in the list) ride free: each vehicle's driver first, then the next passengers
 * listed until the free places are used up. Mirrors private.free_passengers_of in SQL.
 */
export function freePassengerIndexes(
  vehicles: readonly { freePassengers: number; quantity: number; driver?: number }[],
  passengers: number,
): Set<number> {
  const free = new Set(vehicles.filter((v) => v.freePassengers > 0 && v.driver !== undefined).map((v) => v.driver!));
  const slots = freePassengerSlots(vehicles);
  for (let i = 0; i < passengers && free.size < slots; i++) free.add(i);
  return free;
}

/**
 * Fare for a passenger who rides with a vehicle: waived up to the cheapest class on the trip (at the same
 * discount), so an upgrade costs only the difference.
 */
export function fareWithVehicle(fareCentavos: number, cheapestBaseCentavos: number, discountPercent: number): number {
  assertCentavos(fareCentavos);
  return Math.max(0, fareCentavos - applyDiscount(cheapestBaseCentavos, discountPercent));
}

/** Reservation total: every ticket fare plus every service line. */
export function reservationTotal(fares: readonly number[], services: readonly ServiceLine[]): number {
  let total = 0;
  for (const fare of fares) {
    assertCentavos(fare);
    total += fare;
  }
  for (const s of services) {
    assertCentavos(s.unitPriceCentavos);
    if (!Number.isInteger(s.quantity) || s.quantity < 1) throw new RangeError("Service quantity must be a positive integer");
    total += s.unitPriceCentavos * s.quantity;
  }
  return total;
}

/** ₱1,234.50 */
export function formatPeso(centavos: number): string {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(centavos / 100);
}

function assertCentavos(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`Expected non-negative integer centavos, got ${value}`);
}

export { SENIOR_MIN_AGE };
