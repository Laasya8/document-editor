"use client";

import clsx from "clsx";
import {
  Copy,
  FileText,
  FileUp,
  FolderOpen,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  DocumentDetail,
  DocumentListItem,
  UserSummary,
} from "@/lib/types";
import { ConfirmModal } from "./ConfirmModal";
import { Navbar } from "./Navbar";
import { RoleBadge } from "./RoleBadge";
import { useToast } from "./ToastProvider";
import { UploadModal } from "./UploadModal";

interface DashboardClientProps {
  currentUser: UserSummary;
  demoUsers: UserSummary[];
  initialOwned: DocumentListItem[];
  initialShared: DocumentListItem[];
}

type ViewMode = "grid" | "list";
type SortMode = "updated" | "title" | "created";

const VIEW_STORAGE_KEY = "folio-dashboard-view";

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function AvatarStack({
  users,
  totalCount,
}: {
  users: UserSummary[];
  totalCount: number;
}) {
  if (totalCount === 0) return <span>Private</span>;

  const extra = totalCount - users.length;
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex -space-x-1.5">
        {users.map((user) => (
          <span
            key={user.id}
            title={`${user.name} (${user.email})`}
            className="folio-avatar-ring flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-semibold text-white"
            style={{ backgroundColor: user.avatarColor }}
          >
            {user.name[0]?.toUpperCase()}
          </span>
        ))}
        {extra > 0 && (
          <span className="folio-avatar-ring folio-avatar-overflow flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-semibold">
            +{extra}
          </span>
        )}
      </div>
      <span className="hidden sm:inline">
        {totalCount} {totalCount === 1 ? "person" : "people"}
      </span>
    </div>
  );
}

export function DashboardClient({
  currentUser,
  demoUsers,
  initialOwned,
  initialShared,
}: DashboardClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"owned" | "shared">("owned");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [sortMode, setSortMode] = useState<SortMode>("updated");
  const [search, setSearch] = useState("");
  const [ownedDocs, setOwnedDocs] = useState<DocumentListItem[]>(initialOwned);
  const [sharedDocs] = useState<DocumentListItem[]>(initialShared);
  const [creating, setCreating] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [docToDelete, setDocToDelete] = useState<DocumentListItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(VIEW_STORAGE_KEY);
      if (saved === "list" || saved === "grid") {
        setViewMode(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    function handleSlashShortcut(event: KeyboardEvent) {
      if (
        event.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleSlashShortcut);
    return () => window.removeEventListener("keydown", handleSlashShortcut);
  }, []);

  function changeViewMode(next: ViewMode) {
    setViewMode(next);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }

  const filteredDocs = useMemo(() => {
    const source = activeTab === "owned" ? ownedDocs : sharedDocs;
    const query = search.trim().toLowerCase();
    const list = query
      ? source.filter((doc) => doc.title.toLowerCase().includes(query))
      : [...source];

    list.sort((a, b) => {
      if (sortMode === "title") {
        return a.title.localeCompare(b.title);
      }
      if (sortMode === "created") {
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return list;
  }, [activeTab, ownedDocs, sharedDocs, search, sortMode]);

  async function handleCreateDocument() {
    setCreating(true);
    setBannerError(null);
    try {
      const response = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Untitled Document", content: "<p></p>" }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Failed to create document");
      }

      const doc = payload.document as DocumentDetail;
      router.push(`/docs/${doc.id}`);
    } catch (error) {
      setBannerError(
        error instanceof Error ? error.message : "Could not create document"
      );
      setCreating(false);
    }
  }

  async function handleDuplicate(doc: DocumentListItem) {
    const tempId = `temp_copy_${Date.now()}`;
    const nowIso = new Date().toISOString();
    const optimisticCopy: DocumentListItem = {
      id: tempId,
      title: `${doc.title} (Copy)`,
      ownerId: currentUser.id,
      owner: currentUser,
      role: "OWNER",
      shareCount: 0,
      sharedWith: [],
      createdAt: nowIso,
      updatedAt: nowIso,
      excerpt: doc.excerpt,
    };

    // Show the duplicated card/row instantly while persisting to the database
    setDuplicatingId(doc.id);
    setBannerError(null);
    setOwnedDocs((prev) => [optimisticCopy, ...prev]);
    setActiveTab("owned");

    try {
      const response = await fetch(`/api/documents/${doc.id}/duplicate`, {
        method: "POST",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Failed to duplicate document");
      }

      const copy = payload.document as DocumentDetail;
      const persistedItem: DocumentListItem = {
        id: copy.id,
        title: copy.title,
        ownerId: copy.ownerId,
        owner: copy.owner,
        role: "OWNER",
        shareCount: 0,
        sharedWith: [],
        createdAt: copy.createdAt,
        updatedAt: copy.updatedAt,
        excerpt: copy.excerpt,
      };
      setOwnedDocs((prev) =>
        prev.map((item) => (item.id === tempId ? persistedItem : item))
      );
      toast(`Duplicated "${doc.title}"`);
    } catch (error) {
      setOwnedDocs((prev) => prev.filter((item) => item.id !== tempId));
      const message =
        error instanceof Error ? error.message : "Could not duplicate document";
      setBannerError(message);
      toast(message, "error");
    } finally {
      setDuplicatingId(null);
    }
  }

  function handleUploadSuccess(document: DocumentDetail) {
    setUploadOpen(false);
    toast(`Imported "${document.title}"`);
    router.push(`/docs/${document.id}`);
  }

  async function handleConfirmDelete() {
    if (!docToDelete) return;
    setDeleting(true);
    setBannerError(null);

    try {
      const response = await fetch(`/api/documents/${docToDelete.id}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Failed to delete document");
      }

      setOwnedDocs((prev) => prev.filter((item) => item.id !== docToDelete.id));
      toast(`Deleted "${docToDelete.title}"`, "info");
      setDocToDelete(null);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not delete document";
      setBannerError(message);
      toast(message, "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar currentUser={currentUser} demoUsers={demoUsers} />

      <main className="animate-slide-up mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Your documents
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Signed in as{" "}
              <span className="font-medium text-slate-700">
                {currentUser.name}
              </span>{" "}
              · {currentUser.email}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition-all duration-150 hover:border-slate-300 hover:bg-slate-50"
            >
              <FileUp className="h-4 w-4 text-slate-500" />
              Import File
            </button>
            <button
              type="button"
              onClick={handleCreateDocument}
              disabled={creating}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all duration-150 hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {creating ? "Creating…" : "New Document"}
            </button>
          </div>
        </div>

        {bannerError && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {bannerError}
          </div>
        )}

        <div className="mt-7 flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="inline-flex w-fit rounded-xl bg-slate-200/60 p-1">
            <button
              type="button"
              onClick={() => setActiveTab("owned")}
              className={clsx(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition",
                activeTab === "owned"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <FolderOpen className="h-4 w-4" />
              My Documents
              <span
                className={clsx(
                  "rounded-full px-1.5 py-0.5 text-xs",
                  activeTab === "owned"
                    ? "bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                    : "bg-slate-300/60 text-slate-600 dark:bg-zinc-700 dark:text-zinc-300"
                )}
              >
                {ownedDocs.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("shared")}
              className={clsx(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition",
                activeTab === "shared"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <Users className="h-4 w-4" />
              Shared with Me
              <span
                className={clsx(
                  "rounded-full px-1.5 py-0.5 text-xs",
                  activeTab === "shared"
                    ? "bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                    : "bg-slate-300/60 text-slate-600 dark:bg-zinc-700 dark:text-zinc-300"
                )}
              >
                {sharedDocs.length}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:w-64 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by title…"
                className="w-full rounded-xl border border-slate-200/90 bg-white py-2 pl-9 pr-9 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-200/80"
              />
              {!search && (
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-sans text-[10px] font-medium text-slate-400 sm:inline">
                  /
                </kbd>
              )}
            </div>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="Sort documents"
              className="h-[38px] rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-700 shadow-sm outline-none transition focus:border-slate-400"
            >
              <option value="updated">Last updated</option>
              <option value="title">Title (A–Z)</option>
              <option value="created">Date created</option>
            </select>

            <div className="inline-flex h-[38px] items-center rounded-xl border border-slate-200/90 bg-white p-0.5 shadow-sm">
              <button
                type="button"
                onClick={() => changeViewMode("grid")}
                className={clsx(
                  "inline-flex h-7 w-7 items-center justify-center rounded-lg transition",
                  viewMode === "grid"
                    ? "bg-slate-900 text-white"
                    : "text-slate-500 hover:text-slate-900"
                )}
                title="Grid view"
                aria-label="Grid view"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => changeViewMode("list")}
                className={clsx(
                  "inline-flex h-7 w-7 items-center justify-center rounded-lg transition",
                  viewMode === "list"
                    ? "bg-slate-900 text-white"
                    : "text-slate-500 hover:text-slate-900"
                )}
                title="List view"
                aria-label="List view"
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {filteredDocs.length === 0 ? (
          <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <FileText className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              {search.trim()
                ? "No matching documents"
                : activeTab === "owned"
                ? "You haven't created any documents yet"
                : "No documents shared with you yet"}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {search.trim()
                ? "Try adjusting your search query."
                : activeTab === "owned"
                ? "Create a blank document or import a .txt, .md, or .docx file to get started."
                : "When someone shares a document with you, it will appear here with your Editor or Viewer badge."}
            </p>
            {activeTab === "owned" && !search.trim() && (
              <div className="mt-6 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <FileUp className="h-4 w-4" />
                  Import File
                </button>
                <button
                  type="button"
                  onClick={handleCreateDocument}
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800"
                >
                  <Plus className="h-4 w-4" />
                  New Document
                </button>
              </div>
            )}
          </div>
        ) : viewMode === "grid" ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredDocs.map((doc) => {
              const isDuplicating = duplicatingId === doc.id;
              const isPendingCopy = doc.id.startsWith("temp_copy_");
              return (
                <div
                  key={doc.id}
                  className={clsx(
                    "group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-paper transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/90 hover:shadow-paper-hover",
                    isPendingCopy && "pointer-events-none opacity-70"
                  )}
                >
                  <Link href={`/docs/${doc.id}`} className="block flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition-colors duration-200 group-hover:bg-slate-900 group-hover:text-white">
                        <FileText className="h-4 w-4" />
                      </div>
                      <RoleBadge role={doc.role} />
                    </div>

                    <h3 className="mt-4 line-clamp-1 text-[15px] font-semibold tracking-tight text-slate-900">
                      {doc.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-slate-500">
                      {doc.excerpt}
                    </p>
                  </Link>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5 text-xs text-slate-500">
                    <div className="flex min-w-0 items-center gap-1.5 truncate">
                      {doc.role === "OWNER" ? (
                        <AvatarStack
                          users={doc.sharedWith ?? []}
                          totalCount={doc.shareCount}
                        />
                      ) : (
                        <span className="truncate">Owner: {doc.owner.name}</span>
                      )}
                      <span className="text-slate-300">·</span>
                      <span className="shrink-0">
                        {formatRelativeDate(doc.updatedAt)}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        disabled={isDuplicating}
                        onClick={() => void handleDuplicate(doc)}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                        title={`Duplicate ${doc.title}`}
                        aria-label={`Duplicate ${doc.title}`}
                      >
                        {isDuplicating ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {doc.role === "OWNER" && (
                        <button
                          type="button"
                          onClick={() => setDocToDelete(doc)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                          title={`Delete ${doc.title}`}
                          aria-label={`Delete ${doc.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-paper">
            <div className="divide-y divide-slate-100">
              {filteredDocs.map((doc) => {
                const isDuplicating = duplicatingId === doc.id;
                const isPendingCopy = doc.id.startsWith("temp_copy_");
                return (
                  <div
                    key={doc.id}
                    className={clsx(
                      "group flex items-center justify-between gap-4 px-4 py-3.5 transition hover:bg-slate-50/70 sm:px-5",
                      isPendingCopy && "pointer-events-none opacity-70"
                    )}
                  >
                    <Link
                      href={`/docs/${doc.id}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition group-hover:bg-slate-900 group-hover:text-white">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {doc.title}
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          {doc.excerpt}
                        </div>
                      </div>
                    </Link>

                    <div className="flex shrink-0 items-center gap-3 text-xs text-slate-500">
                      <div className="hidden md:block">
                        {doc.role === "OWNER" ? (
                          <AvatarStack
                            users={doc.sharedWith ?? []}
                            totalCount={doc.shareCount}
                          />
                        ) : (
                          <span>Owner: {doc.owner.name}</span>
                        )}
                      </div>
                      <RoleBadge role={doc.role} className="hidden sm:inline-flex" />
                      <span className="hidden w-16 text-right tabular-nums lg:inline">
                        {formatRelativeDate(doc.updatedAt)}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={isDuplicating}
                          onClick={() => void handleDuplicate(doc)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                          title={`Duplicate ${doc.title}`}
                          aria-label={`Duplicate ${doc.title}`}
                        >
                          {isDuplicating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {doc.role === "OWNER" && (
                          <button
                            type="button"
                            onClick={() => setDocToDelete(doc)}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                            title={`Delete ${doc.title}`}
                            aria-label={`Delete ${doc.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      <UploadModal
        open={uploadOpen}
        mode="create"
        onClose={() => setUploadOpen(false)}
        onSuccess={handleUploadSuccess}
      />

      <ConfirmModal
        open={docToDelete !== null}
        title="Delete document?"
        description={
          docToDelete
            ? `"${docToDelete.title}" and all sharing permissions will be permanently deleted.`
            : ""
        }
        confirmLabel="Delete"
        busy={deleting}
        onCancel={() => setDocToDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
