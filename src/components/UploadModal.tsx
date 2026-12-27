"use client";

import clsx from "clsx";
import { AlertCircle, FileUp, UploadCloud, X } from "lucide-react";
import { useRef, useState } from "react";
import {
  ALLOWED_FILE_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_LABEL,
} from "@/lib/constants";
import type { DocumentDetail } from "@/lib/types";

interface UploadModalProps {
  open: boolean;
  mode: "create" | "import";
  documentId?: string;
  onClose: () => void;
  onSuccess: (document: DocumentDetail) => void;
}

export function UploadModal({
  open,
  mode,
  documentId,
  onClose,
  onSuccess,
}: UploadModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importBehavior, setImportBehavior] = useState<"append" | "replace">("append");
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  if (!open) return null;

  function validateClientFile(file: File): string | null {
    const dotIndex = file.name.lastIndexOf(".");
    const ext = dotIndex >= 0 ? file.name.slice(dotIndex).toLowerCase() : "";

    if (!ALLOWED_FILE_EXTENSIONS.includes(ext as (typeof ALLOWED_FILE_EXTENSIONS)[number])) {
      return `Unsupported file type "${ext || "unknown"}". Please upload a ${ALLOWED_FILE_EXTENSIONS.join(", ")} file.`;
    }

    if (file.size === 0) {
      return "The selected file is empty.";
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return `File is too large (${(file.size / (1024 * 1024)).toFixed(2)} MB). Maximum allowed size is ${MAX_FILE_SIZE_LABEL}.`;
    }

    return null;
  }

  function handleSelectFile(file: File | undefined) {
    if (!file) return;
    const validationError = validateClientFile(file);
    if (validationError) {
      setSelectedFile(null);
      setError(validationError);
      return;
    }
    setError(null);
    setSelectedFile(file);
  }

  function resetAndClose() {
    if (uploading) return;
    setSelectedFile(null);
    setError(null);
    setDragActive(false);
    onClose();
  }

  async function handleSubmit() {
    if (!selectedFile) {
      setError("Please select a file first.");
      return;
    }

    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      if (mode === "import") {
        formData.append("mode", importBehavior);
      }

      const endpoint =
        mode === "create"
          ? "/api/documents/upload"
          : `/api/documents/${documentId}/import`;

      const response = await fetch(endpoint, {
        method: "POST",
        body: formData,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Upload failed. Please try again.");
      }

      setSelectedFile(null);
      onSuccess(payload.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm">
      <div className="animate-modal-pop w-full max-w-lg rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xl shadow-slate-900/10">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {mode === "create"
                ? "Import file as new document"
                : "Import file into document"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Supported types:{" "}
              <span className="font-medium text-slate-700">.txt</span>,{" "}
              <span className="font-medium text-slate-700">.md</span>,{" "}
              <span className="font-medium text-slate-700">.docx</span> · Max size:{" "}
              <span className="font-medium text-slate-700">{MAX_FILE_SIZE_LABEL}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleSelectFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              inputRef.current?.click();
            }
          }}
          className={clsx(
            "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-9 text-center transition",
            dragActive
              ? "border-blue-500 bg-blue-50/70"
              : "border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50"
          )}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".txt,.md,.docx"
            className="hidden"
            onChange={(e) => handleSelectFile(e.target.files?.[0])}
          />
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-blue-600 shadow-sm ring-1 ring-slate-200/70">
            {selectedFile ? (
              <FileUp className="h-5 w-5" />
            ) : (
              <UploadCloud className="h-5 w-5" />
            )}
          </div>
          {selectedFile ? (
            <>
              <p className="mt-3 text-sm font-medium text-slate-900">
                {selectedFile.name}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {(selectedFile.size / 1024).toFixed(1)} KB · Click to choose another file
              </p>
            </>
          ) : (
            <>
              <p className="mt-3 text-sm font-medium text-slate-700">
                Click to upload or drag and drop
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Plain text (.txt), Markdown (.md), or Word (.docx) up to {MAX_FILE_SIZE_LABEL}
              </p>
            </>
          )}
        </div>

        {mode === "import" && (
          <div className="mt-4 flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm">
            <span className="text-xs font-medium text-slate-500">Import mode:</span>
            <label className="flex cursor-pointer items-center gap-1.5 text-slate-700">
              <input
                type="radio"
                name="importMode"
                checked={importBehavior === "append"}
                onChange={() => setImportBehavior("append")}
                className="accent-blue-600"
              />
              Append to end
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-slate-700">
              <input
                type="radio"
                name="importMode"
                checked={importBehavior === "replace"}
                onChange={() => setImportBehavior("replace")}
                className="accent-blue-600"
              />
              Replace content
            </label>
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={resetAndClose}
            disabled={uploading}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!selectedFile || uploading}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading
              ? "Importing…"
              : mode === "create"
              ? "Create Document"
              : "Import Content"}
          </button>
        </div>
      </div>
    </div>
  );
}
