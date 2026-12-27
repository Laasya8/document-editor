import { ArrowLeft, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EditorClient } from "@/components/EditorClient";
import { Navbar } from "@/components/Navbar";
import { isAppError } from "@/lib/errors";
import { getSessionUser, listUsers } from "@/lib/services/auth.service";
import { getDocumentForUser } from "@/lib/services/document.service";

export const dynamic = "force-dynamic";

interface DocumentPageProps {
  params: Promise<{ id: string }>;
}

export default async function DocumentPage({ params }: DocumentPageProps) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;

  try {
    const [demoUsers, document] = await Promise.all([
      listUsers(),
      getDocumentForUser(user.id, id),
    ]);
    return (
      <EditorClient
        key={`${document.id}-${user.id}-${document.role}`}
        currentUser={user}
        demoUsers={demoUsers}
        initialDocument={document}
      />
    );
  } catch (error) {
    const demoUsers = await listUsers();
    const status = isAppError(error) ? error.statusCode : 500;
    const message = isAppError(error)
      ? error.message
      : "An unexpected error occurred while loading this document.";

    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar currentUser={user} demoUsers={demoUsers} />
        <main className="mx-auto flex max-w-lg flex-col items-center justify-center px-4 py-24 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 ring-1 ring-red-100">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-red-600">
            HTTP {status}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {status === 403 ? "Access Denied" : "Document Unavailable"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{message}</p>
          <p className="mt-1 text-xs text-slate-500">
            Currently signed in as {user.name} ({user.email}). Switch demo users in the navbar to test another role.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Link>
        </main>
      </div>
    );
  }
}
