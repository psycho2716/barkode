import { SAMPLE_COMPANY_ID } from "@barkode/shared";
import { E2E_PASSWORD, serviceClient, users } from "./env";
import globalTeardown from "./global-teardown";

/** Fresh barkode-test-* accounts for each run. */
export default async function globalSetup() {
  await globalTeardown();
  const admin = serviceClient();
  for (const [role, email] of Object.entries(users)) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: E2E_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: `Test ${role[0]!.toUpperCase()}${role.slice(1)}` },
    });
    if (error) throw error;
    if (role !== "passenger") {
      const { error: e } = await admin.from("profiles").update({ role: role as "admin" | "staff", company_id: SAMPLE_COMPANY_ID }).eq("id", data.user.id);
      if (e) throw e;
    }
  }
}
