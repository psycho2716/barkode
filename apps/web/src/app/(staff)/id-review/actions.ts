"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function reviewId(verificationId: string, approve: boolean): Promise<void> {
  await requireStaff();
  const { error } = await (await createClient()).rpc("review_id", { p_verification_id: verificationId, p_approve: approve });
  if (error) throw new Error(error.message);
  revalidatePath("/id-review");
}
