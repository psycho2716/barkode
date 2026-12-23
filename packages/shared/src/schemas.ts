/** Zod schemas for input shared by the app (reservations) and the dashboard (booth, walk-ins, admin). */
import { z } from "zod";
import { DISCOUNT_CODES, ID_TYPES, MAX_PASSENGERS_PER_RESERVATION } from "./constants";

export const uuid = z.uuid();
/** YYYY-MM-DD */
export const isoDate = z.iso.date();
export const centavos = z.number().int().nonnegative();

const personName = z.string().trim().min(2, "Enter the full name").max(120);
/** Philippine mobile number, 09XXXXXXXXX or +639XXXXXXXXX. */
export const phMobile = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^(09|\+639)\d{9}$/, "Enter a mobile number like 09171234567"));

export const travelerInput = z.object({
  fullName: personName,
  address: z.string().trim().min(5, "Enter the address").max(300),
  birthDate: isoDate,
  contactNumber: phMobile,
  /** The fare type the traveler asks for; each ferry company sets its percent. */
  discountCode: z.enum(DISCOUNT_CODES),
});
export type TravelerInput = z.infer<typeof travelerInput>;

export const reservationServiceInput = z.object({
  serviceRateId: uuid,
  quantity: z.number().int().min(1).max(20),
  plateNumber: z.string().trim().toUpperCase().max(15).optional(),
  /** Which passenger (position in the list) drives this vehicle. */
  driver: z.number().int().min(0).max(MAX_PASSENGERS_PER_RESERVATION - 1).optional(),
});
export type ReservationServiceInput = z.infer<typeof reservationServiceInput>;

export const reservationInput = z.object({
  tripId: uuid,
  passengers: z
    .array(z.object({ travelerId: uuid, classId: uuid }))
    .min(1, "Add at least one passenger")
    .max(MAX_PASSENGERS_PER_RESERVATION, `At most ${MAX_PASSENGERS_PER_RESERVATION} passengers per reservation`)
    .refine((ps) => new Set(ps.map((p) => p.travelerId)).size === ps.length, "A traveler can only be added once"),
  services: z.array(reservationServiceInput).max(10).default([]),
});
export type ReservationInput = z.infer<typeof reservationInput>;

/** Where a company branch is. Codes come from the PSGC list in "./places". */
export const branchInput = z.object({
  name: z.string().trim().min(2, "Enter the branch name").max(120),
  provinceCode: z.string().regex(/^\d{10}$/, "Choose the province"),
  municipalityCode: z.string().regex(/^\d{10}$/, "Choose the city or municipality"),
  zipCode: z.string().trim().regex(/^\d{4}$/, "Enter the 4-digit ZIP code"),
  address: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(30).optional(),
});
export type BranchInput = z.infer<typeof branchInput>;

/** A ferry company registering itself on the dashboard, with its first admin account. */
export const companyRegistrationInput = z.object({
  companyName: z.string().trim().min(2, "Enter the company name").max(120),
  registrationNo: z.string().trim().max(80).optional(),
  companyPhone: z.string().trim().max(30).optional(),
  address: z.string().trim().min(5, "Enter the office address").max(300),
  adminName: z.string().trim().min(2, "Enter your full name").max(120),
  email: z.email("Enter a valid email"),
  password: z.string().min(10, "Use at least 10 characters"),
});
export type CompanyRegistrationInput = z.infer<typeof companyRegistrationInput>;

/** Walk-in entry at the booth: no account, details typed by staff. */
export const walkInInput = z.object({
  tripId: uuid,
  passengers: z
    .array(
      z.object({
        fullName: personName,
        address: z.string().trim().min(2).max(300),
        age: z.number().int().min(0).max(130),
        contactNumber: phMobile.optional(),
        classId: uuid,
        discountTypeId: uuid,
      }),
    )
    .min(1)
    .max(MAX_PASSENGERS_PER_RESERVATION),
  services: z.array(reservationServiceInput).max(10).default([]),
});
export type WalkInInput = z.infer<typeof walkInInput>;

/** Booth staff correcting a reservation. Lighter than walk-in: it keeps whatever the passenger entered. */
export const reservationEditInput = z.object({
  passengers: z
    .array(
      z.object({
        ticketId: uuid.optional(),
        fullName: z.string().trim().min(1, "Enter each passenger's name").max(120),
        age: z.number({ error: "Enter each passenger's age" }).int().min(0).max(130),
        address: z.string().trim().max(300),
        contactNumber: z.string().trim().max(20),
        classId: uuid,
        discountTypeId: uuid,
        free: z.boolean(),
      }),
    )
    .min(1, "Keep at least one passenger")
    .max(MAX_PASSENGERS_PER_RESERVATION),
  services: z.array(reservationServiceInput.extend({ id: uuid.optional(), plateNumber: z.string().trim().toUpperCase().max(15) })).max(10),
});
export type ReservationEditInput = z.infer<typeof reservationEditInput>;

/** What the app reads off an ID photo with ML Kit and sends to the server. */
export const idReadingInput = z.object({
  travelerId: uuid,
  idType: z.enum(ID_TYPES),
  idPhotoPath: z.string().min(1).max(500),
  nameOnId: z.string().trim().max(200).nullable(),
  birthDateOnId: isoDate.nullable(),
});
export type IdReadingInput = z.infer<typeof idReadingInput>;
