"use client";

import {
  ChevronDown,
  ClipboardCopy,
  Download,
  FileCode,
  FileText,
  FileType2,
  Printer,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  buildStandaloneHtmlDocument,
  convertHtmlToMarkdown,
  convertHtmlToPlainText,
  slugifyFilename,
} from "@/lib/services/export.service";
import { useToast } from "./ToastProvider";

interface ExportMenuProps {
  title: string;
  getHtml: () => string;
}

function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Defer revocation so Chromium/Edge/Safari never cancel or stall the download
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function ExportMenu({ title, getHtml }: ExportMenuProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  function handleExportMarkdown() {
    setOpen(false);
    const markdown = convertHtmlToMarkdown(getHtml());
    const filename = `${slugifyFilename(title)}.md`;
    triggerFileDownload(markdown, filename, "text/markdown;charset=utf-8");
    toast(`Exported ${filename}`);
  }

  function handleExportHtml() {
    setOpen(false);
    const html = buildStandaloneHtmlDocument(title, getHtml());
    const filename = `${slugifyFilename(title)}.html`;
    triggerFileDownload(html, filename, "text/html;charset=utf-8");
    toast(`Exported ${filename}`);
  }

  function handleExportText() {
    setOpen(false);
    const text = convertHtmlToPlainText(getHtml());
    const filename = `${slugifyFilename(title)}.txt`;
    triggerFileDownload(text, filename, "text/plain;charset=utf-8");
    toast(`Exported ${filename}`);
  }

  async function handleCopyMarkdown() {
    setOpen(false);
    const markdown = convertHtmlToMarkdown(getHtml());
    try {
      await navigator.clipboard.writeText(markdown);
      toast("Copied document as Markdown");
    } catch {
      toast("Could not access clipboard", "error");
    }
  }

  function handlePrintPdf() {
    setOpen(false);
    setTimeout(() => window.print(), 80);
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
      >
        <Download className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Export</span>
        <ChevronDown className="h-3 w-3 text-slate-400" />
      </button>

      {open && (
        <div className="animate-menu-in absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200/90 bg-white p-1.5 shadow-xl shadow-slate-900/5">
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <FileText className="h-4 w-4 text-slate-400" />
            Markdown (.md)
          </button>
          <button
            type="button"
            onClick={handleExportHtml}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <FileCode className="h-4 w-4 text-slate-400" />
            HTML Document (.html)
          </button>
          <button
            type="button"
            onClick={handleExportText}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <FileType2 className="h-4 w-4 text-slate-400" />
            Plain Text (.txt)
          </button>
          <div className="my-1 h-px bg-slate-100" />
          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <ClipboardCopy className="h-4 w-4 text-slate-400" />
            Copy as Markdown
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Printer className="h-4 w-4 text-slate-400" />
            Print / Save as PDF
          </button>
        </div>
      )}
    </div>
  );
}
