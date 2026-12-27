"use client";

import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { UserSummary } from "@/lib/types";
import { FolioMark } from "./FolioMark";

interface LoginClientProps {
  demoUsers: UserSummary[];
}

function getUserHint(email: string): string {
  if (email === "alice@ajaia.dev") return "Owns Kyoto Trip & Reading List · Editor on Desk Upgrade";
  if (email === "bob@ajaia.dev") return "Owns Sourdough & Terminal Cheatsheet · Editor on Kyoto";
  if (email === "carol@ajaia.dev") return "Owns Desk Upgrade · Viewer on Kyoto · Editor on Terminal";
  return "Workspace member";
}

export function LoginClient({ demoUsers }: LoginClientProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loadingEmail, setLoadingEmail] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function signIn(targetEmail: string) {
    setLoadingEmail(targetEmail);
    setError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Unable to sign in");
      }

      startTransition(() => {
        router.push("/");
        router.refresh();
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in");
      setLoadingEmail(null);
    }
  }

  const busy = loadingEmail !== null || isPending;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f7f7f5] px-4 py-12">
      <div className="animate-slide-up w-full max-w-[420px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <FolioMark className="h-12 w-12 shadow-md" />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">
            Sign in to Folio
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Calm, collaborative documents with version history
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-paper">
          <h2 className="text-sm font-semibold text-slate-900">
            Quick workspace accounts
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Pick a seeded member to jump right in — no password needed
          </p>

          <div className="mt-4 space-y-2">
            {demoUsers.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
                No demo users found in the database. Run{" "}
                <code className="font-mono font-semibold">npm run db:seed</code>{" "}
                after configuring <code className="font-mono">DATABASE_URL</code>.
              </div>
            ) : (
              demoUsers.map((user) => {
                const isThisUser = loadingEmail === user.email;
                return (
                  <button
                    key={user.id}
                    type="button"
                    disabled={busy}
                    onClick={() => signIn(user.email)}
                    className="group flex w-full items-center gap-3 rounded-xl border border-slate-200/90 bg-white p-3 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50/70 hover:shadow-sm disabled:opacity-60 disabled:hover:translate-y-0"
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white shadow-sm"
                      style={{ backgroundColor: user.avatarColor }}
                    >
                      {user.name[0]?.toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900">
                        {user.name}
                      </div>
                      <div className="truncate text-xs text-slate-500">
                        {getUserHint(user.email)}
                      </div>
                    </div>
                    {isThisUser ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-500" />
                    ) : (
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-slate-700" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200/80" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              or email
            </span>
            <div className="h-px flex-1 bg-slate-200/80" />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (email.trim()) {
                void signIn(email.trim());
              }
            }}
            className="flex gap-2"
          >
            <input
              type="email"
              required
              placeholder="alice@ajaia.dev"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-200"
            />
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              Sign in
            </button>
          </form>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <p className="mt-5 text-center text-xs text-slate-400">
          Switch accounts anytime from the top navbar.
        </p>
      </div>
    </div>
  );
}
