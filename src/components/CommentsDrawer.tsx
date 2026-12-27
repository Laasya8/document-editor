"use client";

import clsx from "clsx";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type {
  CommentTypeValue,
  DocumentCommentView,
  UserSummary,
} from "@/lib/types";
import { useToast } from "./ToastProvider";

interface CommentsDrawerProps {
  open: boolean;
  documentId: string;
  currentUser: UserSummary;
  isOwner: boolean;
  canEdit: boolean;
  getSelectedText: () => string;
  onClose: () => void;
  onOpenCountChange: (count: number) => void;
  onSuggestionApplied: (nextHtml: string) => void;
}

function formatRelative(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function CommentsDrawer({
  open,
  documentId,
  currentUser,
  isOwner,
  canEdit,
  getSelectedText,
  onClose,
  onOpenCountChange,
  onSuggestionApplied,
}: CommentsDrawerProps) {
  const { toast } = useToast();
  const [comments, setComments] = useState<DocumentCommentView[]>([]);
  const [filter, setFilter] = useState<"open" | "closed">("open");
  const [mode, setMode] = useState<CommentTypeValue>("COMMENT");
  const [quotedText, setQuotedText] = useState("");
  const [suggestedText, setSuggestedText] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadComments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${documentId}/comments`, {
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Could not load comments");
      }
      const list = (payload.comments ?? []) as DocumentCommentView[];
      setComments(list);
      onOpenCountChange(list.filter((c) => c.status === "OPEN").length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load comments");
    } finally {
      setLoading(false);
    }
  }, [documentId, onOpenCountChange]);

  useEffect(() => {
    if (open) {
      const selected = getSelectedText().trim();
      if (selected) {
        setQuotedText(selected.slice(0, 500));
      }
      void loadComments();
    }
  }, [open, getSelectedText, loadComments]);

  if (!open) return null;

  function syncComments(next: DocumentCommentView[]) {
    setComments(next);
    onOpenCountChange(next.filter((c) => c.status === "OPEN").length);
  }

  function handleCaptureSelection() {
    const selected = getSelectedText().trim();
    if (!selected) {
      toast("Highlight text in the editor first", "info");
      return;
    }
    setQuotedText(selected.slice(0, 500));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    if (mode === "SUGGESTION" && !suggestedText.trim()) {
      setError("Enter suggested replacement text.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${documentId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: mode,
          body: body.trim(),
          quotedText: quotedText.trim() || undefined,
          suggestedText:
            mode === "SUGGESTION" ? suggestedText.trim() : undefined,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Could not post comment");
      }

      const created = payload.comment as DocumentCommentView;
      syncComments([created, ...comments]);
      setBody("");
      setSuggestedText("");
      setQuotedText("");
      setFilter("open");
      toast(mode === "SUGGESTION" ? "Suggestion added" : "Comment posted");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post comment");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAction(
    commentId: string,
    action: "resolve" | "reopen" | "accept" | "reject"
  ) {
    setBusyId(commentId);
    setError(null);
    try {
      const response = await fetch(
        `/api/documents/${documentId}/comments/${commentId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Could not update comment");
      }

      const updated = payload.comment as DocumentCommentView;
      syncComments(
        comments.map((item) => (item.id === commentId ? updated : item))
      );

      if (action === "accept") {
        if (payload.applied && typeof payload.updatedContent === "string") {
          onSuggestionApplied(payload.updatedContent);
          toast("Suggestion accepted & applied");
        } else {
          toast("Marked accepted (quoted text not matched verbatim)", "info");
        }
      } else if (action === "reject") {
        toast("Suggestion rejected", "info");
      } else if (action === "resolve") {
        toast("Comment resolved");
      } else {
        toast("Comment reopened", "info");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(commentId: string) {
    setBusyId(commentId);
    setError(null);
    try {
      const response = await fetch(
        `/api/documents/${documentId}/comments/${commentId}`,
        { method: "DELETE" }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Could not delete comment");
      }
      syncComments(comments.filter((item) => item.id === commentId));
      toast("Comment deleted", "info");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  }

  const openCount = comments.filter((c) => c.status === "OPEN").length;
  const closedCount = comments.length - openCount;
  const visible = comments.filter((c) =>
    filter === "open" ? c.status === "OPEN" : c.status !== "OPEN"
  );

  return (
    <div className="animate-fade-in fixed inset-0 z-40 flex justify-end bg-slate-900/20 backdrop-blur-[1px] print:hidden">
      <div
        className="flex-1"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="animate-modal-pop flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Comments &amp; Suggestions
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close comments panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Composer */}
        <form onSubmit={handleSubmit} className="border-b border-slate-100 p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMode("COMMENT")}
                className={clsx(
                  "rounded-md px-2.5 py-1 font-medium transition",
                  mode === "COMMENT"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                Comment
              </button>
              <button
                type="button"
                onClick={() => setMode("SUGGESTION")}
                className={clsx(
                  "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition",
                  mode === "SUGGESTION"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <Sparkles className="h-3 w-3" />
                Suggest edit
              </button>
            </div>

            <button
              type="button"
              onClick={handleCaptureSelection}
              className="text-[11px] font-medium text-blue-600 transition hover:underline"
            >
              + Quote selection
            </button>
          </div>

          {quotedText && (
            <div className="mb-2 flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs text-slate-700">
              <span className="line-clamp-2 italic">&ldquo;{quotedText}&rdquo;</span>
              <button
                type="button"
                onClick={() => setQuotedText("")}
                className="shrink-0 text-slate-400 hover:text-slate-600"
                aria-label="Clear quote"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {mode === "SUGGESTION" && (
            <input
              type="text"
              value={suggestedText}
              onChange={(e) => setSuggestedText(e.target.value)}
              placeholder="Suggested replacement text…"
              maxLength={500}
              className="mb-2 w-full rounded-lg border border-emerald-300 bg-emerald-50/40 px-3 py-1.5 text-xs text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          )}

          <textarea
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={
              mode === "SUGGESTION"
                ? "Add context for this suggestion…"
                : "Leave feedback or ask a question…"
            }
            maxLength={2000}
            className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />

          <div className="mt-2 flex items-center justify-end">
            <button
              type="submit"
              disabled={submitting || !body.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <MessageSquarePlus className="h-3.5 w-3.5" />
              )}
              {mode === "SUGGESTION" ? "Post suggestion" : "Post comment"}
            </button>
          </div>
        </form>

        {/* Filter tabs */}
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 text-xs">
          <button
            type="button"
            onClick={() => setFilter("open")}
            className={clsx(
              "rounded-md px-2.5 py-1 font-medium transition",
              filter === "open"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            )}
          >
            Open ({openCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter("closed")}
            className={clsx(
              "rounded-md px-2.5 py-1 font-medium transition",
              filter === "closed"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            )}
          >
            Resolved ({closedCount})
          </button>
        </div>

        {/* Feed */}
        <div className="flex-1 overflow-y-auto p-4">
          {error && (
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex h-36 items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading comments…
            </div>
          ) : visible.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              {filter === "open"
                ? "No open comments or suggestions yet."
                : "No resolved threads yet."}
            </div>
          ) : (
            <div className="space-y-3">
              {visible.map((comment) => {
                const isBusy = busyId === comment.id;
                const canDelete =
                  isOwner || comment.author.id === currentUser.id;
                const isSuggestion = comment.type === "SUGGESTION";

                return (
                  <div
                    key={comment.id}
                    className={clsx(
                      "rounded-xl border p-3.5 text-xs transition",
                      isSuggestion
                        ? "border-emerald-200/80 bg-emerald-50/25"
                        : "border-slate-200/90 bg-white"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                          style={{ backgroundColor: comment.author.avatarColor }}
                        >
                          {comment.author.name[0]?.toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-900">
                            {comment.author.name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {formatRelative(comment.createdAt)}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {isSuggestion && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Suggestion
                          </span>
                        )}
                        {comment.status !== "OPEN" && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold capitalize text-slate-600">
                            {comment.status.toLowerCase()}
                          </span>
                        )}
                      </div>
                    </div>

                    {isSuggestion && comment.suggestedText ? (
                      <div className="mt-2.5 rounded-lg border border-slate-200 bg-white p-2 text-xs">
                        {comment.quotedText && (
                          <div className="text-red-700 line-through">
                            {comment.quotedText}
                          </div>
                        )}
                        <div className="font-medium text-emerald-700">
                          → {comment.suggestedText}
                        </div>
                      </div>
                    ) : (
                      comment.quotedText && (
                        <div className="mt-2 border-l-2 border-amber-300 pl-2 italic text-slate-500">
                          &ldquo;{comment.quotedText}&rdquo;
                        </div>
                      )
                    )}

                    <p className="mt-2 whitespace-pre-wrap text-slate-700">
                      {comment.body}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                      <div className="flex items-center gap-1.5">
                        {canEdit && comment.status === "OPEN" && isSuggestion && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAction(comment.id, "accept")}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-medium text-white transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <Check className="h-3 w-3" />
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAction(comment.id, "reject")}
                              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </>
                        )}

                        {canEdit && comment.status === "OPEN" && !isSuggestion && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleAction(comment.id, "resolve")}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            Resolve
                          </button>
                        )}

                        {canEdit && comment.status !== "OPEN" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleAction(comment.id, "reopen")}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Reopen
                          </button>
                        )}
                      </div>

                      {canDelete && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(comment.id)}
                          className="rounded p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          title="Delete comment"
                          aria-label="Delete comment"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
