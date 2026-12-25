"use server";

import { revalidatePath } from "next/cache";
import { manilaLocalToUtcIso } from "@barkode/shared";
import { fail, ok, str, type ActionResult } from "@/lib/actions";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

function refresh() {
  revalidatePath("/manifests", "layout");
  revalidatePath("/admin/trips");
}

/** Booth staff say a sailing left or arrived, or take back a mistaken departure. */
export async function markSailing(tripId: string, step: "departed" | "arrived" | "undo"): Promise<ActionResult> {
  await requireStaff();
  const fn = { departed: "mark_departed", arrived: "mark_arrived", undo: "undo_departed" } as const;
  const { error } = await (await createClient()).rpc(fn[step], { p_trip_id: tripId });
  if (error) return fail(error);
  refresh();
  return ok({ departed: "Marked departed.", arrived: "Marked arrived.", undo: "Back to boarding." }[step]);
}

export async function markRefunded(reservationId: string): Promise<ActionResult> {
  await requireStaff();
  const { error } = await (await createClient()).rpc("mark_refunded", { p_reservation_id: reservationId });
  if (error) return fail(error);
  refresh();
  return ok("Refund recorded.");
}

export async function delaySailing(_p: ActionResult, form: FormData): Promise<ActionResult> {
  await requireStaff();
  const tripId = str(form, "trip_id");
  const date = str(form, "date");
  const time = str(form, "time");
  if (!tripId || !date || !time) return fail("Enter the new date and time.");
  let departs: string;
  try {
    departs = manilaLocalToUtcIso(date, time);
  } catch {
    return fail("Check the date and time.");
  }
  const { error } = await (await createClient()).rpc("delay_trip", { p_trip_id: tripId, p_departs_at: departs });
  if (error) return fail(error);
  refresh();
  return ok("New departure time saved.");
}
