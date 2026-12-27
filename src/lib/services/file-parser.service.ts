import mammoth from "mammoth";
import { marked } from "marked";
import path from "path";
import {
  ALLOWED_FILE_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  type AllowedFileExtension,
  DEFAULT_DOCUMENT_TITLE,
  MAX_DOCUMENT_TITLE_LENGTH,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_LABEL,
} from "@/lib/constants";
import {
  BadRequestError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "@/lib/errors";
import { escapeHtml, sanitizeDocumentHtml } from "@/lib/sanitize";

export interface ParsedDocumentFile {
  title: string;
  html: string;
  extension: AllowedFileExtension;
  sizeBytes: number;
}

export function getFileExtension(fileName: string): string {
  return path.extname(fileName.trim()).toLowerCase();
}

export function deriveTitleFromFilename(fileName: string): string {
  const trimmed = path.basename(fileName.trim());
  const ext = path.extname(trimmed);
  const rawBase = ext ? path.basename(trimmed, ext) : trimmed;
  // Treat dotfiles like ".md" or names made only of punctuation as empty
  const cleaned = rawBase
    .replace(/^\.+/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || ALLOWED_FILE_EXTENSIONS.includes(`.${cleaned.toLowerCase()}` as AllowedFileExtension)) {
    return DEFAULT_DOCUMENT_TITLE;
  }
  return cleaned.slice(0, MAX_DOCUMENT_TITLE_LENGTH);
}

export function validateUploadMetadata(input: {
  fileName: string;
  sizeBytes: number;
  mimeType?: string;
}): AllowedFileExtension {
  const { fileName, sizeBytes, mimeType = "" } = input;

  if (!fileName || !fileName.trim()) {
    throw new BadRequestError("A valid filename is required");
  }

  const ext = getFileExtension(fileName);
  if (!ALLOWED_FILE_EXTENSIONS.includes(ext as AllowedFileExtension)) {
    throw new UnsupportedMediaTypeError(
      `Unsupported file type "${ext || "unknown"}". Please upload a ${ALLOWED_FILE_EXTENSIONS.join(", ")} file.`
    );
  }

  const normalizedMime = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalizedMime && !ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw new UnsupportedMediaTypeError(
      `Unsupported MIME type "${normalizedMime}". Please upload a valid .txt, .md, or .docx file.`
    );
  }

  if (sizeBytes <= 0) {
    throw new BadRequestError("Uploaded file is empty");
  }

  if (sizeBytes > MAX_FILE_SIZE_BYTES) {
    throw new PayloadTooLargeError(
      `File is too large (${(sizeBytes / (1024 * 1024)).toFixed(2)} MB). Maximum allowed size is ${MAX_FILE_SIZE_LABEL}.`
    );
  }

  return ext as AllowedFileExtension;
}

export function convertPlainTextToHtml(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) {
    return "<p></p>";
  }

  const paragraphs = normalized.split(/\n{2,}/);
  const html = paragraphs
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br />")}</p>`)
    .join("\n");

  return sanitizeDocumentHtml(html);
}

export async function convertMarkdownToHtml(markdown: string): Promise<string> {
  const normalized = markdown.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return "<p></p>";
  }

  const rendered = await marked.parse(normalized, {
    async: true,
    breaks: false,
    gfm: true,
  });

  return sanitizeDocumentHtml(rendered);
}

export async function convertDocxBufferToHtml(buffer: Buffer): Promise<string> {
  try {
    const result = await mammoth.convertToHtml({ buffer });
    return sanitizeDocumentHtml(result.value);
  } catch {
    throw new BadRequestError(
      "Could not read the .docx file. Please verify the file is a valid Word document."
    );
  }
}

export async function parseUploadedDocumentFile(input: {
  fileName: string;
  buffer: Buffer;
  mimeType?: string;
}): Promise<ParsedDocumentFile> {
  const extension = validateUploadMetadata({
    fileName: input.fileName,
    sizeBytes: input.buffer.byteLength,
    mimeType: input.mimeType,
  });

  let html: string;
  if (extension === ".txt") {
    html = convertPlainTextToHtml(input.buffer.toString("utf-8"));
  } else if (extension === ".md") {
    html = await convertMarkdownToHtml(input.buffer.toString("utf-8"));
  } else {
    html = await convertDocxBufferToHtml(input.buffer);
  }

  return {
    title: deriveTitleFromFilename(input.fileName),
    html,
    extension,
    sizeBytes: input.buffer.byteLength,
  };
}
