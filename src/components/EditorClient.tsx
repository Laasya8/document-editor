"use client";

import Placeholder from "@tiptap/extension-placeholder";
import Underline from "@tiptap/extension-underline";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Eye,
  FileUp,
  History,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  RefreshCw,
  Save,
  Share2,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  convertHtmlToMarkdown,
  slugifyFilename,
} from "@/lib/services/export.service";
import { FolioHighlight, FolioTextAlign } from "@/lib/tiptap-extensions";
import type {
  DocumentDetail,
  DocumentPresenceView,
  DocumentShareView,
  UserSummary,
} from "@/lib/types";
import { CommentsDrawer } from "./CommentsDrawer";
import { ConfirmModal } from "./ConfirmModal";
import { ExportMenu } from "./ExportMenu";
import { Navbar } from "./Navbar";
import { RoleBadge } from "./RoleBadge";
import { ShareModal } from "./ShareModal";
import { TiptapToolbar } from "./TiptapToolbar";
import { useToast } from "./ToastProvider";
import { UploadModal } from "./UploadModal";
import { VersionHistoryModal } from "./VersionHistoryModal";

interface EditorClientProps {
  currentUser: UserSummary;
  demoUsers: UserSummary[];
  initialDocument: DocumentDetail;
}

type SaveStatus = "saved" | "unsaved" | "saving" | "error";

const AUTOSAVE_DELAY_MS = 800;

export function EditorClient({
  currentUser,
  demoUsers,
  initialDocument,
}: EditorClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const isOwner = initialDocument.role === "OWNER";
  const isViewer = initialDocument.role === "VIEWER";
  const canEdit = !isViewer;

  const [title, setTitle] = useState(initialDocument.title);
  const [shares, setShares] = useState<DocumentShareView[]>(
    initialDocument.shares
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [openCommentCount, setOpenCommentCount] = useState(0);
  const [activeCollaborators, setActiveCollaborators] = useState<
    DocumentPresenceView[]
  >([]);
  const [remoteUpdateAvailable, setRemoteUpdateAvailable] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);

  const lastSavedRef = useRef({
    title: initialDocument.title,
    content: initialDocument.content,
  });
  const latestRef = useRef({
    title: initialDocument.title,
    content: initialDocument.content,
  });
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingInFlightRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const statsRef = useRef<HTMLDivElement>(null);
  const knownUpdatedAtRef = useRef<string>(initialDocument.updatedAt);
  const isTypingRef = useRef(false);
  const typingResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const performSave = useCallback(
    async (saveSource: "autosave" | "manual" = "autosave") => {
      if (!canEdit) return;

      const currentTitle = latestRef.current.title.trim() || "Untitled Document";
      const currentContent = latestRef.current.content;

      if (
        saveSource === "autosave" &&
        currentTitle === lastSavedRef.current.title &&
        currentContent === lastSavedRef.current.content
      ) {
        setSaveStatus("saved");
        return;
      }

      if (savingInFlightRef.current) {
        pendingSaveRef.current = true;
        return;
      }

      savingInFlightRef.current = true;
      pendingSaveRef.current = false;
      setSaveStatus("saving");
      setSaveError(null);

      try {
        const response = await fetch(`/api/documents/${initialDocument.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: currentTitle,
            content: currentContent,
            saveSource,
          }),
        });

        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload.error || "Failed to save document");
        }

        lastSavedRef.current = {
          title: currentTitle,
          content: currentContent,
        };
        if (payload.document?.updatedAt) {
          knownUpdatedAtRef.current = payload.document.updatedAt;
          setRemoteUpdateAvailable(false);
        }

        if (
          latestRef.current.title.trim() === currentTitle &&
          latestRef.current.content === currentContent
        ) {
          setSaveStatus("saved");
        } else {
          setSaveStatus("unsaved");
        }

        if (saveSource === "manual") {
          toast("Saved checkpoint to history");
        }
      } catch (error) {
        setSaveStatus("error");
        setSaveError(
          error instanceof Error ? error.message : "Error saving document"
        );
        if (saveSource === "manual") {
          toast("Failed to save document", "error");
        }
      } finally {
        savingInFlightRef.current = false;
        if (pendingSaveRef.current) {
          pendingSaveRef.current = false;
          void performSave("autosave");
        }
      }
    },
    [canEdit, initialDocument.id, toast]
  );

  const scheduleAutosave = useCallback(() => {
    if (!canEdit) return;
    setSaveStatus("unsaved");
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      void performSave("autosave");
    }, AUTOSAVE_DELAY_MS);
  }, [canEdit, performSave]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      FolioHighlight,
      FolioTextAlign,
      Placeholder.configure({
        placeholder: canEdit
          ? "Start writing your document…"
          : "This document is empty.",
      }),
    ],
    content: initialDocument.content,
    editable: canEdit,
    immediatelyRender: false,
    onUpdate: ({ editor: activeEditor }) => {
      if (!canEdit) return;
      latestRef.current.content = activeEditor.getHTML();
      scheduleAutosave();

      if (!isTypingRef.current) {
        isTypingRef.current = true;
        void sendPresenceHeartbeat();
      }
      if (typingResetRef.current) {
        clearTimeout(typingResetRef.current);
      }
      typingResetRef.current = setTimeout(() => {
        isTypingRef.current = false;
      }, 4000);
    },
  });

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      if (typingResetRef.current) {
        clearTimeout(typingResetRef.current);
      }
    };
  }, []);

  // Real-time presence heartbeat (serverless-safe, pauses when tab is hidden)
  const sendPresenceHeartbeat = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const response = await fetch(
        `/api/documents/${initialDocument.id}/presence`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isTyping: isTypingRef.current }),
        }
      );
      if (!response.ok) return;
      const payload = await response.json().catch(() => null);
      if (!payload) return;

      if (Array.isArray(payload.activeCollaborators)) {
        setActiveCollaborators(payload.activeCollaborators);
      }
      if (typeof payload.openCommentCount === "number") {
        setOpenCommentCount(payload.openCommentCount);
      }
      if (
        typeof payload.documentUpdatedAt === "string" &&
        payload.documentUpdatedAt > knownUpdatedAtRef.current &&
        !savingInFlightRef.current
      ) {
        setRemoteUpdateAvailable(true);
      }
    } catch {
      // silent retry on next heartbeat
    }
  }, [initialDocument.id]);

  useEffect(() => {
    void sendPresenceHeartbeat();
    const interval = setInterval(() => {
      void sendPresenceHeartbeat();
    }, 10_000);
    return () => clearInterval(interval);
  }, [sendPresenceHeartbeat]);

  useEffect(() => {
    function handleOutsideStats(event: MouseEvent) {
      if (statsRef.current && !statsRef.current.contains(event.target as Node)) {
        setStatsOpen(false);
      }
    }
    if (statsOpen) {
      document.addEventListener("mousedown", handleOutsideStats);
    }
    return () => document.removeEventListener("mousedown", handleOutsideStats);
  }, [statsOpen]);

  const handleManualSave = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    void performSave("manual");
  }, [performSave]);

  const getCurrentHtml = useCallback(
    () => editor?.getHTML() ?? latestRef.current.content,
    [editor]
  );

  const getSelectedText = useCallback(() => {
    if (!editor) return "";
    const { from, to } = editor.state.selection;
    if (from === to) return "";
    return editor.state.doc.textBetween(from, to, " ");
  }, [editor]);

  const handleSuggestionApplied = useCallback(
    (nextHtml: string) => {
      editor?.commands.setContent(nextHtml, false);
      latestRef.current.content = nextHtml;
      lastSavedRef.current.content = nextHtml;
      setSaveStatus("saved");
    },
    [editor]
  );

  // Sync browser tab title with the current document name
  useEffect(() => {
    const docName = title.trim() || "Untitled Document";
    document.title = `${docName} — Folio`;
    return () => {
      document.title = "Folio — Collaborative Document Editor";
    };
  }, [title]);

  // Keyboard shortcuts: Ctrl+S (save), Ctrl+Shift+S (export .md), Esc (exit focus mode)
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (event.shiftKey) {
          const markdown = convertHtmlToMarkdown(getCurrentHtml());
          const filename = `${slugifyFilename(title)}.md`;
          const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = filename;
          link.style.display = "none";
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          toast(`Exported ${filename}`);
        } else if (canEdit) {
          handleManualSave();
        }
      } else if (
        event.key === "Escape" &&
        focusMode &&
        !shareOpen &&
        !historyOpen &&
        !commentsOpen &&
        !uploadOpen &&
        !deleteOpen
      ) {
        setFocusMode(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    canEdit,
    commentsOpen,
    deleteOpen,
    focusMode,
    getCurrentHtml,
    handleManualSave,
    historyOpen,
    shareOpen,
    title,
    toast,
    uploadOpen,
  ]);

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    latestRef.current.title = nextTitle;
    scheduleAutosave();
  }

  function handleTitleBlur() {
    if (!canEdit) return;
    if (!title.trim()) {
      setTitle("Untitled Document");
      latestRef.current.title = "Untitled Document";
    }
  }

  async function handleOpenHistory() {
    if (canEdit && saveStatus === "unsaved") {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      await performSave("autosave");
    }
    setHistoryOpen(true);
  }

  function handleVersionRestored(restoredDoc: DocumentDetail) {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setTitle(restoredDoc.title);
    editor?.commands.setContent(restoredDoc.content, false);
    latestRef.current = {
      title: restoredDoc.title,
      content: restoredDoc.content,
    };
    lastSavedRef.current = {
      title: restoredDoc.title,
      content: restoredDoc.content,
    };
    setSaveStatus("saved");
    setSaveError(null);
    toast("Version restored");
  }

  function handleImportSuccess(updatedDoc: DocumentDetail) {
    setUploadOpen(false);
    editor?.commands.setContent(updatedDoc.content, false);
    latestRef.current.content = updatedDoc.content;
    lastSavedRef.current.content = updatedDoc.content;
    setSaveStatus("saved");
    setSaveError(null);
    toast("Content imported");
  }

  async function handleDuplicate() {
    setDuplicating(true);
    try {
      const response = await fetch(
        `/api/documents/${initialDocument.id}/duplicate`,
        { method: "POST" }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Could not duplicate document");
      }
      const copy = payload.document as DocumentDetail;
      toast("Created a copy in My Documents");
      router.push(`/docs/${copy.id}`);
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Could not duplicate document",
        "error"
      );
    } finally {
      setDuplicating(false);
    }
  }

  async function handleConfirmDelete() {
    setDeleting(true);
    try {
      const response = await fetch(`/api/documents/${initialDocument.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "Failed to delete document");
      }
      toast("Document deleted", "info");
      router.push("/");
      router.refresh();
    } catch (error) {
      setSaveStatus("error");
      setSaveError(
        error instanceof Error ? error.message : "Could not delete document"
      );
      toast("Failed to delete document", "error");
      setDeleting(false);
      setDeleteOpen(false);
    }
  }

  const plainText = editor?.getText() ?? "";
  const words = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
  const characters = plainText.length;
  const charsNoSpaces = plainText.replace(/\s+/g, "").length;
  const paragraphs = plainText.trim()
    ? plainText.split(/\n+/).filter((line) => line.trim()).length
    : 0;
  const readingMinutes = Math.max(1, Math.ceil(words / 200));

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      {!focusMode && (
        <Navbar
          currentUser={currentUser}
          demoUsers={demoUsers}
          leftSlot={
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Link
                href="/"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                title="Back to documents"
                aria-label="Back to documents"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>

              <input
                type="text"
                value={title}
                readOnly={isViewer}
                onChange={(e) => handleTitleChange(e.target.value)}
                onBlur={handleTitleBlur}
                maxLength={200}
                aria-label="Document title"
                className="min-w-0 flex-1 truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-slate-900 outline-none transition hover:border-slate-200 focus:border-blue-400 focus:bg-white read-only:hover:border-transparent sm:max-w-xs"
              />

              <RoleBadge
                role={initialDocument.role}
                className="hidden md:inline-flex"
              />

              {canEdit && (
                <div className="hidden items-center gap-1.5 text-xs lg:flex">
                  {saveStatus === "saving" && (
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Saving…
                    </span>
                  )}
                  {saveStatus === "saved" && (
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <Check className="h-3.5 w-3.5" />
                      Saved
                    </span>
                  )}
                  {saveStatus === "unsaved" && (
                    <span className="text-slate-400">Unsaved changes</span>
                  )}
                  {saveStatus === "error" && (
                    <span className="inline-flex items-center gap-1 text-red-600">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Error saving
                    </span>
                  )}
                </div>
              )}
            </div>
          }
          rightSlot={
            <div className="flex items-center gap-1.5">
              {activeCollaborators.length > 0 && (
                <div
                  className="mr-1 hidden items-center gap-1.5 lg:flex"
                  title={activeCollaborators
                    .map((c) => `${c.user.name}${c.isTyping ? " (editing)" : " (viewing)"}`)
                    .join(", ")}
                >
                  <div className="flex -space-x-1.5">
                    {activeCollaborators.slice(0, 3).map((collab) => (
                      <div key={collab.user.id} className="relative">
                        <span
                          className="folio-avatar-ring flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                          style={{ backgroundColor: collab.user.avatarColor }}
                        >
                          {collab.user.name[0]?.toUpperCase()}
                        </span>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-1 ring-white ${
                            collab.isTyping
                              ? "animate-pulse bg-emerald-500"
                              : "bg-emerald-400"
                          }`}
                        />
                      </div>
                    ))}
                  </div>
                  {activeCollaborators.some((c) => c.isTyping) && (
                    <span className="max-w-[110px] truncate text-[11px] font-medium text-emerald-700">
                      {activeCollaborators.find((c) => c.isTyping)?.user.name.split(" ")[0]} editing…
                    </span>
                  )}
                </div>
              )}

              {canEdit && (
                <>
                  <button
                    type="button"
                    onClick={() => setUploadOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
                    title="Import file into document"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    <span className="hidden xl:inline">Import</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleManualSave}
                    disabled={saveStatus === "saving"}
                    title="Save document (Ctrl+S)"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Save</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setCommentsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
                title="Comments & suggestions"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                {openCommentCount > 0 && (
                  <span className="rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800">
                    {openCommentCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleOpenHistory()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
                title="View version history"
              >
                <History className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">History</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDuplicate()}
                disabled={duplicating}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
                title="Make a copy"
                aria-label="Make a copy"
              >
                {duplicating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setFocusMode(true)}
                className="hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-900 sm:inline-flex"
                title="Focus mode"
                aria-label="Enter focus mode"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>

              <ExportMenu title={title} getHtml={getCurrentHtml} />

              {isOwner && (
                <>
                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-blue-700"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Share</span>
                    {shares.length > 0 && (
                      <span className="rounded-full bg-white/20 px-1.5 text-[10px]">
                        {shares.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteOpen(true)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                    title="Delete document"
                    aria-label="Delete document"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          }
        />
      )}

      {focusMode && (
        <div className="fixed right-4 top-4 z-30 flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-3 py-1.5 text-xs shadow-md backdrop-blur-md print:hidden">
          {canEdit && (
            <span className="text-slate-500">
              {saveStatus === "saving"
                ? "Saving…"
                : saveStatus === "saved"
                ? "Saved"
                : saveStatus === "error"
                ? "Error"
                : "Unsaved"}
            </span>
          )}
          <span className="text-slate-300">|</span>
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            className="inline-flex items-center gap-1 font-medium text-slate-700 transition hover:text-slate-900"
            title="Exit focus mode (Esc)"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Exit focus
          </button>
        </div>
      )}

      <main
        className={
          focusMode
            ? "mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16"
            : "mx-auto max-w-4xl px-4 py-6 sm:px-6"
        }
      >
        {remoteUpdateAvailable && !focusMode && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-800 print:hidden">
            <span>Newer changes were saved by a collaborator in another session.</span>
            <button
              type="button"
              onClick={() => {
                setRemoteUpdateAvailable(false);
                router.refresh();
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 font-medium text-white transition hover:bg-blue-700"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </button>
          </div>
        )}

        {!focusMode && isViewer && (
          <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600 shadow-sm print:hidden">
            <Eye className="h-4 w-4 shrink-0 text-slate-500" />
            <span>
              <strong className="font-semibold text-slate-800">View Only</strong> —
              You have read-only access to this document owned by{" "}
              {initialDocument.owner.name}. You can read, copy, or export it, but editing is disabled.
            </span>
          </div>
        )}

        {saveError && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 print:hidden">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        {!focusMode && canEdit && (
          <div className="sticky top-[68px] z-20 mb-4 flex items-center justify-between gap-2 print:hidden">
            <TiptapToolbar editor={editor} />
            <div className="shrink-0 text-xs lg:hidden">
              {saveStatus === "saving" && (
                <span className="text-slate-500">Saving…</span>
              )}
              {saveStatus === "saved" && (
                <span className="text-emerald-700">Saved</span>
              )}
              {saveStatus === "error" && (
                <span className="text-red-600">Error</span>
              )}
            </div>
          </div>
        )}

        <article className="animate-slide-up rounded-2xl border border-slate-200/80 bg-white px-6 py-9 shadow-paper sm:px-14 sm:py-12">
          <div className={`ajaia-editor ${isViewer ? "is-readonly" : ""}`}>
            <EditorContent editor={editor} />
          </div>
        </article>

        {!focusMode && (
          <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400 print:hidden">
            <div className="flex items-center gap-3">
              <span>Owner: {initialDocument.owner.name}</span>
              <span className="text-slate-300">·</span>

              <div className="relative" ref={statsRef}>
                <button
                  type="button"
                  onClick={() => setStatsOpen((prev) => !prev)}
                  className="tabular-nums underline-offset-2 transition hover:text-slate-700 hover:underline"
                  title="Click for detailed reading stats"
                >
                  {words} {words === 1 ? "word" : "words"} · ~{readingMinutes} min read
                </button>

                {statsOpen && (
                  <div className="animate-modal-pop absolute bottom-7 left-0 z-20 w-52 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-lg">
                    <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Document Stats
                    </div>
                    <div className="space-y-1.5 tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Words</span>
                        <span className="font-semibold">{words}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Characters</span>
                        <span className="font-semibold">{characters}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Excluding spaces</span>
                        <span className="font-semibold">{charsNoSpaces}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Paragraphs</span>
                        <span className="font-semibold">{paragraphs}</span>
                      </div>
                      <div className="flex justify-between border-t border-slate-100 pt-1.5">
                        <span className="text-slate-500">Reading time</span>
                        <span className="font-semibold">~{readingMinutes} min</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <span>
              {canEdit
                ? "Ctrl+S save · Ctrl+Shift+S export .md"
                : "Read-only preview"}
            </span>
          </footer>
        )}
      </main>

      {isOwner && (
        <ShareModal
          open={shareOpen}
          documentId={initialDocument.id}
          documentTitle={title}
          owner={initialDocument.owner}
          demoUsers={demoUsers}
          initialShares={shares}
          onClose={() => setShareOpen(false)}
          onSharesChanged={setShares}
        />
      )}

      {canEdit && (
        <UploadModal
          open={uploadOpen}
          mode="import"
          documentId={initialDocument.id}
          onClose={() => setUploadOpen(false)}
          onSuccess={handleImportSuccess}
        />
      )}

      <CommentsDrawer
        open={commentsOpen}
        documentId={initialDocument.id}
        currentUser={currentUser}
        isOwner={isOwner}
        canEdit={canEdit}
        getSelectedText={getSelectedText}
        onClose={() => setCommentsOpen(false)}
        onOpenCountChange={setOpenCommentCount}
        onSuggestionApplied={handleSuggestionApplied}
      />

      <VersionHistoryModal
        open={historyOpen}
        documentId={initialDocument.id}
        currentTitle={title}
        currentContent={getCurrentHtml()}
        canEdit={canEdit}
        onClose={() => setHistoryOpen(false)}
        onRestored={handleVersionRestored}
      />

      {isOwner && (
        <ConfirmModal
          open={deleteOpen}
          title="Delete document?"
          description={`"${title}" and all sharing permissions will be permanently deleted.`}
          confirmLabel="Delete"
          busy={deleting}
          onCancel={() => setDeleteOpen(false)}
          onConfirm={handleConfirmDelete}
        />
      )}
    </div>
  );
}
