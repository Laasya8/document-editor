import { redirect } from "next/navigation";
import { LoginClient } from "@/components/LoginClient";
import { getSessionUser, listUsers } from "@/lib/services/auth.service";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) {
    redirect("/");
  }

  const demoUsers = await listUsers().catch(() => []);
  return <LoginClient demoUsers={demoUsers} />;
}
