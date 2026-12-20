import { MAX_PASSENGERS_PER_RESERVATION } from "@barkode/shared";

/** Liveness check for Vercel and uptime monitors. */
export function GET() {
  return Response.json({ ok: true, service: "barkode-web", maxPassengersPerReservation: MAX_PASSENGERS_PER_RESERVATION });
}
