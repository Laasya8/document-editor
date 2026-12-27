"use client";

import { AlertCircle, Check, Link2, Trash2, UserPlus, X } from "lucide-react";
import { useState } from "react";
import type {
  DocumentShareView,
  ShareRoleValue,
  UserSummary,
} from "@/lib/types";
import { useToast } from "./ToastProvider";

interface ShareModalProps {
  open: boolean;
  documentId: string;
  documentTitle: string;
  owner: UserSummary;
  demoUsers: UserSummary[];
  initialShares: DocumentShareView[];
  onClose: () => void;
  onSharesChanged: (shares: DocumentShareView[]) => void;
}

export function ShareModal({
  open,
  documentId,
  documentTitle,
  owner,
  demoUsers,
  initialShares,
  onClose,
  onSharesChanged,
}: ShareModalProps) {
  const { toast } = useToast();
  const [shares, setShares] = useState<DocumentShareView[]>(initialShares);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRoleValue>("EDITOR");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleCopyLink() {
    const shareUrl = `${window.location.origin}/docs/${documentId}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast("Share link copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast("Could not copy link", "error");
    }
  }

  const suggestions = demoUsers.filter(
    (user) =>
      user.id !== owner.id && !shares.some((share) => share.userId === user.id)
  );

  function syncShares(next: DocumentShareView[]) {
    setShares(next);
    onSharesChanged(next);
  }

  async function handleGrant(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;

    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${documentId}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), role }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Could not share document");
      }

      const share = payload.share as DocumentShareView;
      const existingIndex = shares.findIndex((item) => item.userId === share.userId);
      const next =
        existingIndex >= 0
          ? shares.map((item) => (item.userId === share.userId ? share : item))
          : [...shares, share];

      syncShares(next);
      setEmail("");
      toast(`Shared with ${share.user.name} as ${share.role.toLowerCase()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to share document");
    } finally {
      setBusy(false);
    }
  }

  async function handleRoleChange(targetUserId: string, nextRole: ShareRoleValue) {
    const previous = shares;
    // Optimistic update for instant feel
    syncShares(
      shares.map((item) =>
        item.userId === targetUserId ? { ...item, role: nextRole } : item
      )
    );
    setUpdatingUserId(targetUserId);
    setError(null);
    try {
      const response = await fetch(
        `/api/documents/${documentId}/shares/${targetUserId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: nextRole }),
        }
      );

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Could not update role");
      }

      const updated = payload.share as DocumentShareView;
      syncShares(
        previous.map((item) => (item.userId === targetUserId ? updated : item))
      );
    } catch (err) {
      syncShares(previous);
      setError(err instanceof Error ? err.message : "Failed to update role");
    } finally {
      setUpdatingUserId(null);
    }
  }

  async function handleRevoke(targetUserId: string) {
    const previous = shares;
    // Optimistic removal for instant feel
    syncShares(shares.filter((item) => item.userId !== targetUserId));
    setUpdatingUserId(targetUserId);
    setError(null);
    try {
      const response = await fetch(
        `/api/documents/${documentId}/shares/${targetUserId}`,
        { method: "DELETE" }
      );

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Could not revoke access");
      }
      toast("Access revoked", "info");
    } catch (err) {
      syncShares(previous);
      setError(err instanceof Error ? err.message : "Failed to revoke access");
    } finally {
      setUpdatingUserId(null);
    }
  }

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm">
      <div className="animate-modal-pop w-full max-w-lg rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xl shadow-slate-900/10">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-slate-900">
              Share &ldquo;{documentTitle}&rdquo;
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Grant Editor or Viewer permissions by email
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close share modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleGrant} className="mt-5 flex flex-col gap-2 sm:flex-row">
          <input
            type="email"
            required
            placeholder="name@ajaia.dev"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as ShareRoleValue)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          >
            <option value="EDITOR">Editor</option>
            <option value="VIEWER">Viewer</option>
          </select>
          <button
            type="submit"
            disabled={busy || !email.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            {busy ? "Adding…" : "Share"}
          </button>
        </form>

        {suggestions.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500">Quick add:</span>
            {suggestions.map((user) => (
              <button
                key={user.id}
                type="button"
                onClick={() => setEmail(user.email)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: user.avatarColor }}
                />
                {user.name}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-6">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            People with access
          </h3>
          <div className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                  style={{ backgroundColor: owner.avatarColor }}
                >
                  {owner.name[0]?.toUpperCase()}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900">
                    {owner.name} (you)
                  </div>
                  <div className="truncate text-xs text-slate-500">
                    {owner.email}
                  </div>
                </div>
              </div>
              <span className="text-xs font-medium text-slate-500">Owner</span>
            </div>

            {shares.length === 0 ? (
              <div className="px-3.5 py-4 text-center text-xs text-slate-500">
                Only you have access to this document.
              </div>
            ) : (
              shares.map((share) => {
                const isUpdating = updatingUserId === share.userId;
                return (
                  <div
                    key={share.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                        style={{ backgroundColor: share.user.avatarColor }}
                      >
                        {share.user.name[0]?.toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900">
                          {share.user.name}
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          {share.user.email}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <select
                        value={share.role}
                        disabled={isUpdating}
                        onChange={(e) =>
                          handleRoleChange(
                            share.userId,
                            e.target.value as ShareRoleValue
                          )
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 outline-none focus:border-blue-500 disabled:opacity-50"
                        aria-label={`Change role for ${share.user.name}`}
                      >
                        <option value="EDITOR">Editor</option>
                        <option value="VIEWER">Viewer</option>
                      </select>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleRevoke(share.userId)}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        title={`Remove ${share.user.name}`}
                        aria-label={`Remove ${share.user.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied link
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" />
                Copy link
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
