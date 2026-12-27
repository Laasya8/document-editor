import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/DashboardClient";
import { getSessionUser, listUsers } from "@/lib/services/auth.service";
import { listDocumentsForUser } from "@/lib/services/document.service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const [demoUsers, documents] = await Promise.all([
    listUsers(),
    listDocumentsForUser(user.id),
  ]);

  return (
    <DashboardClient
      key={user.id}
      currentUser={user}
      demoUsers={demoUsers}
      initialOwned={documents.owned}
      initialShared={documents.shared}
    />
  );
}
