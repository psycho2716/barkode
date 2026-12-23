/** App reservations close this long before departure. `create_reservation` enforces the same rule. */
export const RESERVATION_CLOSE_MINUTES = 30;

/** Can a passenger still reserve this trip? Boarding opens earlier than reservations close. */
export function isOpenForReservation(trip: { status: string; departs_at: string }, now: number): boolean {
  return (
    (trip.status === "scheduled" || trip.status === "boarding") &&
    new Date(trip.departs_at).getTime() > now + RESERVATION_CLOSE_MINUTES * 60_000
  );
}
