import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export default async function Home() {
  const session = await getSession();
  if (!session || session.profile.role === "passenger") redirect("/login");
  redirect(session.profile.role === "admin" ? "/admin" : "/booth");
}
