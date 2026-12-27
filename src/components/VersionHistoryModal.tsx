"use client";

import clsx from "clsx";
import {
  AlertCircle,
  BookmarkPlus,
  Clock,
  Eye,
  GitCompareArrows,
  History,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type BlockDiffItem,
  computeDocumentDiff,
  type InlineDiffToken,
} from "@/lib/services/diff.service";
import { stripDangerousHtml } from "@/lib/services/export.service";
import type { DocumentDetail, DocumentVersionView } from "@/lib/types";

interface VersionHistoryModalProps {
  open: boolean;
  documentId: string;
  currentTitle: string;
  currentContent: string;
  canEdit: boolean;
  onClose: () => void;
  onRestored: (document: DocumentDetail) => void;
}

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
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

function renderInlineTokens(tokens: InlineDiffToken[]) {
  return tokens.map((token, idx) => {
    if (token.type === "add") {
      return (
        <ins
          key={idx}
          className="rounded-sm bg-emerald-100 px-0.5 text-emerald-900 no-underline decoration-emerald-600"
        >
          {token.text}
        </ins>
      );
    }
    if (token.type === "remove") {
      return (
        <del
          key={idx}
          className="rounded-sm bg-red-100 px-0.5 text-red-800 line-through decoration-red-500"
        >
          {token.text}
        </del>
      );
    }
    return <span key={idx}>{token.text}</span>;
  });
}

function getBlockClassName(tag: BlockDiffItem["tag"]): string {
  switch (tag) {
    case "h1":
      return "text-[2rem] font-bold leading-tight tracking-tight text-slate-900 mb-3 mt-1";
    case "h2":
      return "text-[1.45rem] font-semibold leading-snug tracking-tight text-slate-900 mt-6 mb-2.5";
    case "h3":
      return "text-[1.18rem] font-semibold leading-snug text-slate-800 mt-5 mb-2";
    case "h4":
      return "text-base font-semibold text-slate-800 mt-4 mb-1.5";
    case "li":
      return "text-base leading-relaxed text-slate-800 pl-5 relative before:content-['•'] before:absolute before:left-1.5 before:text-slate-400 my-1";
    case "blockquote":
      return "border-l-[3px] border-slate-300 pl-4 italic text-slate-600 my-3 text-base leading-relaxed";
    case "pre":
      return "font-mono text-sm bg-slate-900 text-slate-100 px-4 py-3 rounded-lg my-3 whitespace-pre-wrap";
    case "hr":
      return "border-t border-slate-200 my-6";
    default:
      return "text-base leading-[1.7] text-slate-800 mb-3";
  }
}

function renderDiffBlock(block: BlockDiffItem, index: number) {
  if (block.tag === "hr" && block.kind === "equal") {
    return <hr key={index} className="my-6 border-slate-200" />;
  }

  const baseClass = getBlockClassName(block.tag);

  if (block.kind === "equal") {
    if (block.text === "") {
      return (
        <div key={index} className="h-5" aria-hidden="true" />
      );
    }
    return (
      <div key={index} className={baseClass}>
        {block.text}
      </div>
    );
  }

  if (block.kind === "add") {
    return (
      <div
        key={index}
        className={clsx(
          baseClass,
          "group relative -mx-3 rounded-md border-l-4 border-emerald-500 bg-emerald-50/95 px-3 py-1 text-emerald-950"
        )}
      >
        <span
          className="mr-2 inline-flex h-4 w-4 select-none items-center justify-center rounded bg-emerald-200/80 align-middle text-[10px] font-bold text-emerald-800"
          title="Added line"
        >
          <Plus className="h-2.5 w-2.5" />
        </span>
        {block.text === "" ? (
          <span className="text-xs italic text-emerald-700">
            (Added blank line)
          </span>
        ) : (
          <span>{block.text}</span>
        )}
      </div>
    );
  }

  if (block.kind === "remove") {
    return (
      <div
        key={index}
        className={clsx(
          baseClass,
          "group relative -mx-3 rounded-md border-l-4 border-red-400 bg-red-50/95 px-3 py-1 text-red-900"
        )}
      >
        <span
          className="mr-2 inline-flex h-4 w-4 select-none items-center justify-center rounded bg-red-200/80 align-middle text-[10px] font-bold text-red-800"
          title="Deleted line"
        >
          <Minus className="h-2.5 w-2.5" />
        </span>
        {block.text === "" ? (
          <span className="text-xs italic text-red-700">
            (Deleted blank line)
          </span>
        ) : (
          <del className="line-through decoration-red-500/80">{block.text}</del>
        )}
      </div>
    );
  }

  // Modified block with inline word-by-word diff (just like Google Docs!)
  return (
    <div
      key={index}
      className={clsx(
        baseClass,
        "relative -mx-3 rounded-md border-l-4 border-amber-400/80 bg-slate-50/70 px-3 py-1"
      )}
    >
      {renderInlineTokens(block.tokens)}
    </div>
  );
}

export function VersionHistoryModal({
  open,
  documentId,
  currentTitle,
  currentContent,
  canEdit,
  onClose,
  onRestored,
}: VersionHistoryModalProps) {
  const [versions, setVersions] = useState<DocumentVersionView[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showChanges, setShowChanges] = useState(true);
  const [loading, setLoading] = useState(false);
  const [savingNamed, setSavingNamed] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [labelInput, setLabelInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadVersions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${documentId}/versions`, {
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Could not load version history");
      }

      const list = (payload.versions ?? []) as DocumentVersionView[];
      setVersions(list);
      setSelectedId((prev) =>
        prev && list.some((item) => item.id === prev)
          ? prev
          : list[0]?.id ?? null
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load version history"
      );
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    if (open) {
      void loadVersions();
    }
  }, [open, loadVersions]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Precompute diffs for each version vs its immediate predecessor (older revision)
  const diffsById = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof computeDocumentDiff> | null
    >();

    for (let i = 0; i < versions.length; i++) {
      const current = versions[i]!;
      const previous = versions[i + 1] ?? null; // versions are sorted newest-first
      if (!previous) {
        map.set(current.id, null);
      } else {
        map.set(
          current.id,
          computeDocumentDiff(
            { title: previous.title, content: previous.content },
            { title: current.title, content: current.content }
          )
        );
      }
    }

    return map;
  }, [versions]);

  if (!open) return null;

  const selectedIndex = versions.findIndex((item) => item.id === selectedId);
  const effectiveIndex = selectedIndex >= 0 ? selectedIndex : 0;
  const selectedVersion = versions[effectiveIndex] ?? null;
  const previousVersion = versions[effectiveIndex + 1] ?? null;
  const selectedDiff = selectedVersion
    ? diffsById.get(selectedVersion.id) ?? null
    : null;

  const isSelectedCurrent =
    selectedVersion !== null &&
    effectiveIndex === 0 &&
    selectedVersion.title === currentTitle.trim() &&
    selectedVersion.content === currentContent;

  async function handleSaveNamedVersion(e: React.FormEvent) {
    e.preventDefault();
    const label = labelInput.trim();
    if (!label) return;

    setSavingNamed(true);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${documentId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Could not save named version");
      }

      const created = payload.version as DocumentVersionView;
      setVersions((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setLabelInput("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save named version"
      );
    } finally {
      setSavingNamed(false);
    }
  }

  async function handleRestore() {
    if (!selectedVersion || !canEdit) return;
    setRestoring(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/documents/${documentId}/versions/${selectedVersion.id}/restore`,
        { method: "POST" }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Could not restore version");
      }

      const nextVersions = (payload.versions ?? []) as DocumentVersionView[];
      setVersions(nextVersions);
      setSelectedId(nextVersions[0]?.id ?? null);
      onRestored(payload.document as DocumentDetail);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not restore version"
      );
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex flex-col bg-[#f7f7f5]">
      {/* Google Docs-style top bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 shadow-sm sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <History className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-slate-900">
              Version History
            </h2>
            <p className="truncate text-xs text-slate-500">
              {selectedVersion
                ? `${formatTimestamp(selectedVersion.createdAt)} · Edited by ${selectedVersion.savedBy.name}`
                : currentTitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {selectedDiff && (
            <button
              type="button"
              onClick={() => setShowChanges((prev) => !prev)}
              className={clsx(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                showChanges
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
              title="Toggle inline change highlights"
            >
              {showChanges ? (
                <GitCompareArrows className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {showChanges ? "Showing changes" : "Show changes"}
              </span>
            </button>
          )}

          {canEdit && selectedVersion && !isSelectedCurrent && (
            <button
              type="button"
              disabled={restoring}
              onClick={handleRestore}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
            >
              {restoring ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              {restoring ? "Restoring…" : "Restore this version"}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" />
            Close
          </button>
        </div>
      </header>

      {/* Main split pane */}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Document preview pane */}
        <section className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
          {error && (
            <div className="mx-auto mb-4 flex max-w-3xl items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading version history…
            </div>
          ) : !selectedVersion ? (
            <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
              <Clock className="h-8 w-8 text-slate-300" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                No versions recorded yet
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Versions are saved automatically whenever you or a collaborator edit this document.
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl">
              {/* Author + diff legend strip */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{
                      backgroundColor: selectedVersion.savedBy.avatarColor,
                    }}
                  />
                  <span className="truncate text-xs font-semibold text-slate-900">
                    {selectedVersion.savedBy.name}
                  </span>
                  {selectedVersion.label && (
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 ring-1 ring-inset ring-blue-200">
                      {selectedVersion.label}
                    </span>
                  )}
                  {isSelectedCurrent && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                      Current
                    </span>
                  )}
                </div>

                {selectedDiff && showChanges ? (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-emerald-700 ring-1 ring-inset ring-emerald-200">
                      <span className="h-2 w-2 rounded-sm bg-emerald-500" />
                      +{selectedDiff.addedWords} words added
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 text-red-700 ring-1 ring-inset ring-red-200">
                      <span className="h-2 w-2 rounded-sm bg-red-500" />
                      −{selectedDiff.removedWords} words deleted
                    </span>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    {previousVersion
                      ? "Clean preview (changes hidden)"
                      : "Initial version · no prior revision to compare"}
                  </span>
                )}
              </div>

              {/* Paper surface */}
              <article className="rounded-2xl border border-slate-200/90 bg-white px-6 py-8 shadow-paper sm:px-12 sm:py-10">
                {/* Document title row (with inline diff when title changed!) */}
                <div className="mb-6 border-b border-slate-100 pb-4">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Document title
                  </div>
                  <div className="mt-1 text-lg font-bold tracking-tight text-slate-900">
                    {showChanges && selectedDiff?.titleTokens
                      ? renderInlineTokens(selectedDiff.titleTokens)
                      : selectedVersion.title}
                  </div>
                </div>

                {/* Body: Diff view vs clean HTML view */}
                {showChanges && selectedDiff ? (
                  selectedDiff.hasChanges ? (
                    <div>
                      {selectedDiff.blocks.map((block, index) =>
                        renderDiffBlock(block, index)
                      )}
                    </div>
                  ) : (
                    <div>
                      <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
                        No text differences compared to the previous snapshot (same content saved as a checkpoint).
                      </div>
                      <div
                        className="ajaia-editor is-readonly"
                        dangerouslySetInnerHTML={{
                          __html:
                            stripDangerousHtml(selectedVersion.content) ||
                            "<p></p>",
                        }}
                      />
                    </div>
                  )
                ) : (
                  <div
                    className="ajaia-editor is-readonly"
                    dangerouslySetInnerHTML={{
                      __html:
                        stripDangerousHtml(selectedVersion.content) ||
                        "<p></p>",
                    }}
                  />
                )}
              </article>

              {previousVersion && showChanges && (
                <p className="mt-3 text-center text-[11px] text-slate-500">
                  Comparing against previous revision from{" "}
                  <strong className="font-medium text-slate-700">
                    {formatTimestamp(previousVersion.createdAt)}
                  </strong>{" "}
                  by {previousVersion.savedBy.name}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Right timeline sidebar */}
        <aside className="flex w-full shrink-0 flex-col border-t border-slate-200 bg-white md:w-80 md:border-l md:border-t-0">
          {canEdit && (
            <form
              onSubmit={handleSaveNamedVersion}
              className="border-b border-slate-100 p-4"
            >
              <label
                htmlFor="named-version-input"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Name current version
              </label>
              <div className="mt-2 flex gap-1.5">
                <input
                  id="named-version-input"
                  type="text"
                  maxLength={80}
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  placeholder="e.g. Ready for review"
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
                <button
                  type="submit"
                  disabled={savingNamed || !labelInput.trim()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingNamed ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5" />
                  )}
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="border-b border-slate-100 px-4 py-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Timeline ({versions.length})
            </h3>
            {!canEdit && (
              <p className="mt-0.5 text-[11px] text-slate-400">
                View-only access — restoring is disabled
              </p>
            )}
          </div>

          <div className="max-h-72 flex-1 overflow-y-auto p-2 md:max-h-none">
            {versions.map((version, index) => {
              const isSelected = selectedVersion?.id === version.id;
              const matchesCurrent =
                index === 0 &&
                version.title === currentTitle.trim() &&
                version.content === currentContent;
              const diff = diffsById.get(version.id) ?? null;

              return (
                <button
                  key={version.id}
                  type="button"
                  onClick={() => setSelectedId(version.id)}
                  className={clsx(
                    "mb-1.5 flex w-full flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition",
                    isSelected
                      ? "border-blue-300 bg-blue-50/80 shadow-sm"
                      : "border-transparent hover:bg-slate-50"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {formatTimestamp(version.createdAt)}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {formatRelative(version.createdAt)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5 text-xs text-slate-600">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: version.savedBy.avatarColor }}
                      />
                      <span className="truncate">{version.savedBy.name}</span>
                    </div>

                    {diff && (diff.addedWords > 0 || diff.removedWords > 0) && (
                      <div className="flex shrink-0 items-center gap-1 text-[10px] font-semibold">
                        {diff.addedWords > 0 && (
                          <span className="rounded bg-emerald-50 px-1 py-0.5 text-emerald-700">
                            +{diff.addedWords}
                          </span>
                        )}
                        {diff.removedWords > 0 && (
                          <span className="rounded bg-red-50 px-1 py-0.5 text-red-700">
                            −{diff.removedWords}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {version.label && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                        {version.label}
                      </span>
                    )}
                    {matchesCurrent && (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                        Current
                      </span>
                    )}
                    {index === versions.length - 1 && !version.label && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        Original
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
