import { serviceClient } from "./env";

/** Delete every barkode-test-* account and what it booked. */
export default async function globalTeardown() {
  const admin = serviceClient();
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data?.users ?? []) {
    if (!u.email?.startsWith("barkode-test-")) continue;
    await admin.from("reservations").delete().or(`account_id.eq.${u.id},created_by.eq.${u.id}`);
    const { data: files } = await admin.storage.from("id-photos").list(u.id, { limit: 1000 });
    for (const dir of files ?? []) {
      const { data: inner } = await admin.storage.from("id-photos").list(`${u.id}/${dir.name}`);
      const paths = (inner ?? []).map((f) => `${u.id}/${dir.name}/${f.name}`);
      if (paths.length) await admin.storage.from("id-photos").remove(paths);
    }
    await admin.auth.admin.deleteUser(u.id);
  }
  // Companies registered by the tests (their admin was deleted above). Cascades to their routes, vessels and trips.
  await admin.from("companies").delete().like("contact_email", "barkode-test-%");
}
