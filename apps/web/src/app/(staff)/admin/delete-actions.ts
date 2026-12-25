"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, type ActionResult } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type Table = "trips" | "routes" | "vessels" | "accommodation_classes" | "service_rates" | "company_branches";

/**
 * One delete, never a cascade by hand: foreign keys keep anything with bookings behind it, and Row Level
 * Security limits it to this company's admins (a refused delete removes no rows and reports no error).
 */
async function remove(table: Table, id: string, path: string, inUse: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from(table).delete().eq("id", id).select("id");
  if (error) return fail(error.code === "23503" ? inUse : error);
  if (!data?.length) return fail("Nothing was deleted. It may already be gone, or it isn't yours.");
  revalidatePath(path);
  return ok("Deleted.");
}

export async function deleteTrip(id: string) {
  await requireAdmin();
  const { data } = await (await createClient()).from("trips").select("schedule_id").eq("id", id).maybeSingle();
  // The timetable would only make it again: cancelling is how a day is skipped.
  if (data?.schedule_id) return fail("This sailing comes from the timetable. Cancel it to skip the day.");
  return remove("trips", id, "/admin/trips", "This trip has reservations or tickets, so it stays on record. Cancel it instead.");
}
export async function deleteRoute(id: string) {
  return remove("routes", id, "/admin/routes", "This route has timetable rows, trips or bookings. Remove them first, or deactivate the route instead.");
}
export async function deleteService(id: string) {
  return remove("service_rates", id, "/admin/routes", "This service is on past reservations. Untick “Offered” to stop selling it.");
}
export async function deleteVessel(id: string) {
  return remove("vessels", id, "/admin/fleet", "This vessel is on the timetable or has trips. Remove them first, or take it out of service instead.");
}
export async function deleteClass(id: string) {
  return remove("accommodation_classes", id, "/admin/fleet", "This class is used by vessel seats, fares or past trips. Clear its seats and fares first; a class that has sailed stays on record.");
}
export async function deleteBranch(id: string) {
  return remove("company_branches", id, "/admin/branches", "This branch is still in use. Close it instead.");
}
