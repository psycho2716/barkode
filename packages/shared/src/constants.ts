/** Business constants shared by the app, the dashboard and the database seed. */

/** All times are stored in UTC and shown in Philippine time. */
export const DISPLAY_TIME_ZONE = "Asia/Manila";

/** A QR code holds about 2,950 bytes and dense codes scan poorly from a phone, so cap passengers per reservation. */
export const MAX_PASSENGERS_PER_RESERVATION = 10;

/** ID mismatches before an account is suspended from reserving (open question; planned default). */
export const MISMATCH_SUSPEND_LIMIT = 3;

/** Failed on-device ID reads before the ID goes to the staff review list. */
export const MAX_ID_READ_ATTEMPTS = 2;

/** Unpaid reservations expire this many minutes before departure (open question; planned default). */
export const RESERVATION_EXPIRY_MINUTES_BEFORE_DEPARTURE = 30;

/** Age (on the day of the trip) at which the senior citizen fare applies. */
export const SENIOR_MIN_AGE = 60;

export const USER_ROLES = ["passenger", "staff", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const TRIP_STATUSES = ["scheduled", "boarding", "departed", "arrived", "cancelled"] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

export const RESERVATION_STATUSES = ["reserved", "issued", "completed", "cancelled", "expired"] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const RESERVATION_SOURCES = ["app", "walk_in"] as const;
export type ReservationSource = (typeof RESERVATION_SOURCES)[number];

export const TICKET_STATUSES = ["reserved", "issued", "boarded", "cancelled", "no_show"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** Ticket statuses that hold a seat. */
export const SEAT_HOLDING_TICKET_STATUSES: readonly TicketStatus[] = ["reserved", "issued", "boarded"];

export const ID_STATUSES = ["pending", "verified", "mismatch"] as const;
export type IdStatus = (typeof ID_STATUSES)[number];

/** Valid ID types (open question; planned default list). */
export const ID_TYPES = [
  "philsys",
  "drivers_license",
  "passport",
  "umid",
  "postal_id",
  "voters_id",
  "school_id",
  "senior_citizen_id",
  "pwd_id",
] as const;
export type IdType = (typeof ID_TYPES)[number];

export const ID_TYPE_LABELS: Record<IdType, string> = {
  philsys: "PhilSys National ID",
  drivers_license: "Driver's license",
  passport: "Passport",
  umid: "UMID",
  postal_id: "Postal ID",
  voters_id: "Voter's ID",
  school_id: "School ID",
  senior_citizen_id: "Senior citizen ID",
  pwd_id: "PWD ID",
};

export const ID_VERIFICATION_RESULTS = ["verified", "mismatch", "needs_review", "rejected"] as const;
export type IdVerificationResult = (typeof ID_VERIFICATION_RESULTS)[number];

export const ID_VERIFICATION_METHODS = ["automatic", "staff_review"] as const;
export type IdVerificationMethod = (typeof ID_VERIFICATION_METHODS)[number];

/** Codes of the seeded discount types. Admins may change percents but not codes. */
export const DISCOUNT_CODES = ["regular", "student", "senior", "pwd"] as const;
export type DiscountCode = (typeof DISCOUNT_CODES)[number];

export const DISCOUNT_LABELS: Record<DiscountCode, string> = {
  regular: "Regular",
  student: "Student",
  senior: "Senior citizen",
  pwd: "Person with disability",
};

/** The sample company that owns the seed data (migration 700). */
export const SAMPLE_COMPANY_ID = "5a3b1e00-0000-4000-8000-000000000001";
