"use server";

import { revalidatePath } from "next/cache";
import { manilaLocalToUtcIso } from "@barkode/shared";
import { fail, ok, pesosToCentavos, str, type ActionResult } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// Every action re-checks the role; RLS enforces it again in the database.
async function db() {
  await requireAdmin();
  return createClient();
}

async function dbWithCompany() {
  const { companyId } = await requireAdmin();
  return { supabase: await createClient(), companyId };
}

// ------------------------------------------------------------------ ports and routes
export async function addPort(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const name = str(form, "name");
  if (!name) return fail("Enter the port name.");
  const { error } = await (await db()).from("ports").insert({ name, city: str(form, "city") });
  if (error) return fail(error);
  revalidatePath("/admin/routes");
  return ok(`Added ${name}.`);
}

export async function addRoute(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const origin = str(form, "origin_port_id");
  const destination = str(form, "destination_port_id");
  const duration = Number(str(form, "duration_min"));
  if (!origin || !destination) return fail("Pick both ports.");
  if (origin === destination) return fail("Origin and destination must differ.");
  if (!Number.isInteger(duration) || duration <= 0) return fail("Enter the duration in minutes.");
  const { supabase, companyId } = await dbWithCompany();
  const { data: route, error } = await supabase
    .from("routes")
    .insert({ origin_port_id: origin, destination_port_id: destination, duration_min: duration })
    .select("id")
    .single();
  if (error) return fail(error);
  // With one open branch there is no choice to make: it handles the new route.
  const { data: branches } = await supabase.from("company_branches").select("id").eq("company_id", companyId).eq("active", true);
  if (branches?.length === 1) await supabase.from("branch_routes").insert({ branch_id: branches[0]!.id, route_id: route.id });
  revalidatePath("/admin/routes");
  return ok("Route added. Set its fares and services below.");
}

export async function setRouteActive(routeId: string, active: boolean): Promise<void> {
  await (await db()).from("routes").update({ active }).eq("id", routeId);
  revalidatePath("/admin/routes");
}

/** Fares for one route: one field per class, named fare_<class id>, in pesos. Empty removes the fare. */
export async function saveFares(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const routeId = str(form, "route_id");
  if (!routeId) return fail("Missing route.");
  const supabase = await db();
  const upserts: { route_id: string; class_id: string; price_centavos: number }[] = [];
  const removals: string[] = [];
  for (const [key, raw] of form.entries()) {
    if (!key.startsWith("fare_") || typeof raw !== "string") continue;
    const classId = key.slice(5);
    if (raw.trim() === "") {
      removals.push(classId);
      continue;
    }
    const centavos = pesosToCentavos(raw.trim());
    if (centavos === null) return fail(`"${raw}" is not a peso amount.`);
    upserts.push({ route_id: routeId, class_id: classId, price_centavos: centavos });
  }
  if (upserts.length) {
    const { error } = await supabase.from("fares").upsert(upserts, { onConflict: "route_id,class_id" });
    if (error) return fail(error);
  }
  if (removals.length) {
    const { error } = await supabase.from("fares").delete().eq("route_id", routeId).in("class_id", removals);
    if (error) return fail(error);
  }
  revalidatePath("/admin/routes");
  return ok("Fares saved.");
}

function freePassengers(form: FormData): number | null {
  const n = Number(str(form, "free_passengers") || "0");
  return Number.isInteger(n) && n >= 0 && n <= 10 ? n : null;
}

export async function addService(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const routeId = str(form, "route_id");
  const name = str(form, "name");
  const price = pesosToCentavos(str(form, "price"));
  const free = freePassengers(form);
  if (!routeId || !name || price === null) return fail("Enter the service name and price.");
  if (free === null) return fail("Free passengers must be a whole number from 0 to 10.");
  const { error } = await (await db()).from("service_rates").insert({
    route_id: routeId,
    name,
    price_centavos: price,
    needs_plate_number: form.get("needs_plate_number") === "on",
    needs_driver: form.get("needs_driver") === "on",
    free_passengers: free,
  });
  if (error) return fail(error);
  revalidatePath("/admin/routes");
  return ok(`Added ${name}.`);
}

export async function updateService(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const id = str(form, "id");
  const price = pesosToCentavos(str(form, "price"));
  const free = freePassengers(form);
  if (!id || price === null) return fail("Enter a price.");
  if (free === null) return fail("Free passengers must be a whole number from 0 to 10.");
  const { error } = await (await db())
    .from("service_rates")
    .update({ price_centavos: price, free_passengers: free, active: form.get("active") === "on", needs_driver: form.get("needs_driver") === "on" })
    .eq("id", id);
  if (error) return fail(error);
  revalidatePath("/admin/routes");
  return ok("Saved.");
}

// ------------------------------------------------------------------ vessels and classes
export async function addClass(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const name = str(form, "name");
  if (!name) return fail("Enter the class name.");
  const { error } = await (await db())
    .from("accommodation_classes")
    .insert({ name, sort_order: Number(str(form, "sort_order") ?? 0) || 0 });
  if (error) return fail(error);
  revalidatePath("/admin/fleet");
  return ok(`Added ${name}.`);
}

export async function addVessel(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const name = str(form, "name");
  if (!name) return fail("Enter the vessel name.");
  const { error } = await (await db()).from("vessels").insert({ name });
  if (error) return fail(error);
  revalidatePath("/admin/fleet");
  return ok(`Added ${name}. Set its seats below.`);
}

/** Seats per class for one vessel, fields seats_<class id>. 0 or empty removes the class from the vessel. */
export async function saveSeats(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const vesselId = str(form, "vessel_id");
  if (!vesselId) return fail("Missing vessel.");
  const supabase = await db();
  for (const [key, raw] of form.entries()) {
    if (!key.startsWith("seats_") || typeof raw !== "string") continue;
    const classId = key.slice(6);
    const seats = raw.trim() === "" ? 0 : Number(raw);
    if (!Number.isInteger(seats) || seats < 0) return fail("Seats must be whole numbers.");
    const { error } =
      seats === 0
        ? await supabase.from("vessel_seats").delete().eq("vessel_id", vesselId).eq("class_id", classId)
        : await supabase.from("vessel_seats").upsert({ vessel_id: vesselId, class_id: classId, seats });
    if (error) {
      if (/no_overbooking/.test(error.message)) return fail("Some trips already have more passengers than that in this class.");
      return fail(error);
    }
  }
  revalidatePath("/admin/fleet");
  return ok("Seats saved. Upcoming trips on this vessel were updated.");
}

export async function setVesselActive(vesselId: string, active: boolean): Promise<void> {
  await (await db()).from("vessels").update({ active }).eq("id", vesselId);
  revalidatePath("/admin/fleet");
}

// ------------------------------------------------------------------ discounts
export async function saveDiscount(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const id = str(form, "id");
  const name = str(form, "name");
  const percent = Number(str(form, "percent"));
  if (!id || !name) return fail("Enter a name.");
  if (!(percent >= 0 && percent <= 100)) return fail("The percent must be 0 to 100.");
  const { error } = await (await db()).from("discount_types").update({ name, percent }).eq("id", id);
  if (error) return fail(error);
  revalidatePath("/admin/discounts");
  return ok(`${name} saved. New reservations use it; issued tickets keep their fare.`);
}

// ------------------------------------------------------------------ schedules
const bookedKept = (n: number) =>
  n ? ` ${n} sailing${n === 1 ? " already has" : "s already have"} passengers and stay${n === 1 ? "s" : ""} as booked.` : "";

/** Add a row to the weekly timetable, or change one (when the form carries its id). */
export async function saveSchedule(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const id = str(form, "id");
  const routeId = str(form, "route_id");
  const vesselId = str(form, "vessel_id");
  const time = str(form, "time");
  const days = form.getAll("days").map(Number);
  if (!routeId || !vesselId || !time) return fail("Pick the route, vessel and departure time.");
  if (!days.length) return fail("Pick at least one day.");
  const { data: kept, error } = await (await db()).rpc("save_trip_schedule", {
    p_id: id as string, // null adds a new row
    p_route_id: routeId,
    p_vessel_id: vesselId,
    p_time: time,
    p_days: days,
  });
  if (error) return fail(error);
  revalidatePath("/admin/trips");
  return ok(`${id ? "Timetable updated." : "Added to the timetable."}${bookedKept(kept ?? 0)}`);
}

export async function removeSchedule(id: string): Promise<ActionResult> {
  const { data: kept, error } = await (await db()).rpc("remove_trip_schedule", { p_id: id });
  if (error) return fail(error);
  revalidatePath("/admin/trips");
  return ok(`Removed.${bookedKept(kept ?? 0)}`);
}

/** An extra sailing outside the timetable, on one date. */
export async function createTrip(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const routeId = str(form, "route_id");
  const vesselId = str(form, "vessel_id");
  const date = str(form, "date");
  const time = str(form, "time");
  if (!routeId || !vesselId || !date || !time) return fail("Pick the route, vessel, date and time.");
  let departs: string;
  try {
    departs = manilaLocalToUtcIso(date, time);
  } catch {
    return fail("Check the date and time.");
  }
  if (new Date(departs) < new Date()) return fail("That departure is in the past.");
  const { supabase, companyId } = await dbWithCompany();
  const { error } = await supabase.from("trips").insert({ company_id: companyId, route_id: routeId, vessel_id: vesselId, departs_at: departs });
  if (error) return fail(/duplicate key/.test(error.message) ? "That vessel already leaves at that time." : error);
  revalidatePath("/admin/trips");
  return ok("Sailing added.");
}

async function changeSailing(fn: "cancel_trip" | "restore_trip", tripId: string): Promise<ActionResult> {
  const { error } = await (await db()).rpc(fn, { p_trip_id: tripId });
  if (error) return fail(error);
  revalidatePath("/admin/trips");
  revalidatePath("/manifests", "layout");
  return ok(fn === "cancel_trip" ? "Sailing cancelled." : "Sailing restored.");
}

export async function cancelSailing(tripId: string): Promise<ActionResult> {
  return changeSailing("cancel_trip", tripId);
}

export async function restoreSailing(tripId: string): Promise<ActionResult> {
  return changeSailing("restore_trip", tripId);
}

// ------------------------------------------------------------------ accounts
export async function setRole(userId: string, role: "passenger" | "staff" | "admin"): Promise<ActionResult> {
  const { error } = await (await db()).rpc("admin_set_role", { p_user_id: userId, p_role: role });
  revalidatePath("/admin/accounts");
  return error ? fail(error) : ok("Role updated.");
}

export async function setSuspended(userId: string, suspended: boolean): Promise<ActionResult> {
  const { error } = await (await db()).rpc("admin_set_suspended", { p_user_id: userId, p_suspended: suspended });
  revalidatePath("/admin/accounts");
  return error ? fail(error) : ok(suspended ? "Account suspended." : "Account reinstated.");
}

/** Create a confirmed staff or admin account with a temporary password (needs SUPABASE_SECRET_KEY). */
export async function createStaffAccount(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const { companyId } = await requireAdmin();
  const email = str(form, "email");
  const fullName = str(form, "full_name");
  const password = str(form, "password");
  const role = str(form, "role") === "admin" ? "admin" : "staff";
  if (!email || !fullName) return fail("Enter the name and email.");
  if (!password || password.length < 10) return fail("Use a temporary password of at least 10 characters.");
  const service = createServiceClient();
  if (!service) return fail("Creating accounts needs SUPABASE_SECRET_KEY on the server (see the README).");
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) return fail(error);
  const { error: roleError } = await service.from("profiles").update({ role, company_id: companyId }).eq("id", data.user.id);
  if (roleError) return fail(roleError);
  revalidatePath("/admin/accounts");
  return ok(`Created ${email} as ${role}. Give them the temporary password in person.`);
}

// ------------------------------------------------------------------ company profile
export async function saveCompany(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const { supabase, companyId } = await dbWithCompany();
  const name = str(form, "name");
  const contactEmail = str(form, "contact_email");
  if (!name || name.length < 2) return fail("Enter the company name.");
  if (!contactEmail || !/^[^@\s]+@[^@\s]+$/.test(contactEmail)) return fail("Enter a valid contact email.");
  const { error } = await supabase
    .from("companies")
    .update({
      name,
      registration_no: str(form, "registration_no"),
      contact_email: contactEmail,
      contact_phone: str(form, "contact_phone"),
      address: str(form, "address"),
    })
    .eq("id", companyId);
  if (error) return fail(/duplicate key/.test(error.message) ? "Another company already uses that name." : error);
  revalidatePath("/", "layout");
  return ok("Company details saved. Passengers see the new name in the app.");
}
