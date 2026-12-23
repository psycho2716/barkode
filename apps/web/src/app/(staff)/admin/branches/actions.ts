"use server";

import { revalidatePath } from "next/cache";
import { branchInput } from "@barkode/shared";
import { placeNames } from "@barkode/shared/places";
import { fail, ok, str, type ActionResult } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Add a branch, or change one and the routes it handles. RLS keeps it to the admin's own company. */
export async function saveBranch(_p: ActionResult, form: FormData): Promise<ActionResult> {
  const { companyId } = await requireAdmin();
  const id = str(form, "id");
  const parsed = branchInput.safeParse({
    name: str(form, "name") ?? "",
    provinceCode: str(form, "province_code") ?? "",
    municipalityCode: str(form, "municipality_code") ?? "",
    zipCode: str(form, "zip_code") ?? "",
    address: str(form, "address") ?? undefined,
    phone: str(form, "phone") ?? undefined,
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form.");
  const b = parsed.data;
  const names = placeNames(b);
  if (!names) return fail("That city or municipality is not in that province.");
  const row = {
    name: b.name,
    province_code: b.provinceCode,
    province: names.province,
    municipality_code: b.municipalityCode,
    municipality: names.municipality,
    zip_code: b.zipCode,
    address: b.address ?? null,
    phone: b.phone ?? null,
    active: id ? form.get("active") === "on" : true,
  };
  const supabase = await createClient();
  const saved = id
    ? await supabase.from("company_branches").update(row).eq("id", id).eq("company_id", companyId).select("id").single()
    : await supabase.from("company_branches").insert({ ...row, company_id: companyId }).select("id").single();
  if (saved.error) return fail(saved.error.code === "23505" ? "You already have a branch with that name." : saved.error);

  // Add first, then remove only the routes the form showed and left unticked, so a failure hides nothing.
  const routes = form.getAll("route_id").map(String);
  const unticked = form.getAll("shown_route_id").map(String).filter((r) => !routes.includes(r));
  const { data: existing } = await supabase.from("branch_routes").select("route_id").eq("branch_id", saved.data.id);
  const added = routes.filter((r) => !existing?.some((l) => l.route_id === r));
  if (added.length) {
    const linked = await supabase.from("branch_routes").insert(added.map((route_id) => ({ branch_id: saved.data.id, route_id })));
    if (linked.error) return fail(linked.error);
  }
  if (unticked.length) {
    const removed = await supabase.from("branch_routes").delete().eq("branch_id", saved.data.id).in("route_id", unticked);
    if (removed.error) return fail(removed.error);
  }
  revalidatePath("/admin/branches");
  revalidatePath("/admin/routes");
  return ok(id ? "Branch saved." : `Added ${b.name}.`);
}
