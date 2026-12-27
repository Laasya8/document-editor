import { describe, expect, it } from "vitest";
import { MAX_FILE_SIZE_BYTES } from "@/lib/constants";
import {
  BadRequestError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "@/lib/errors";
import {
  deriveTitleFromFilename,
  parseUploadedDocumentFile,
  validateUploadMetadata,
} from "@/lib/services/file-parser.service";
import { createMinimalDocxBuffer } from "./helpers/create-docx";

describe("file-parser.service — Validation & Parsing", () => {
  it("parses .txt files into escaped paragraphs", async () => {
    const buffer = Buffer.from("Hello <script>alert(1)</script>\n\nSecond paragraph\nLine 2");
    const parsed = await parseUploadedDocumentFile({
      fileName: "meeting_notes.txt",
      buffer,
      mimeType: "text/plain",
    });

    expect(parsed.title).toBe("meeting notes");
    expect(parsed.extension).toBe(".txt");
    expect(parsed.html).toContain("&lt;script&gt;");
    expect(parsed.html).not.toContain("<script>");
    expect(parsed.html).toContain("<br />");
  });

  it("parses .md files into sanitized HTML preserving headings and lists", async () => {
    const markdown = `# Project Brief\n\n- **Bold** item\n- *Italic* item\n\n<script>bad()</script>`;
    const parsed = await parseUploadedDocumentFile({
      fileName: "project-brief.md",
      buffer: Buffer.from(markdown),
      mimeType: "text/markdown",
    });

    expect(parsed.title).toBe("project brief");
    expect(parsed.html).toContain("<h1>Project Brief</h1>");
    expect(parsed.html).toContain("<strong>Bold</strong>");
    expect(parsed.html).toContain("<em>Italic</em>");
    expect(parsed.html).not.toContain("<script>");
  });

  it("parses valid .docx files with mammoth", async () => {
    const docxBuffer = createMinimalDocxBuffer(
      "This content came from a Word document.",
      "Imported Heading"
    );
    const parsed = await parseUploadedDocumentFile({
      fileName: "quarterly_report.docx",
      buffer: docxBuffer,
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    expect(parsed.title).toBe("quarterly report");
    expect(parsed.extension).toBe(".docx");
    expect(parsed.html).toContain("Imported Heading");
    expect(parsed.html).toContain("This content came from a Word document.");
  });

  it("rejects corrupted .docx files with a friendly error", async () => {
    await expect(
      parseUploadedDocumentFile({
        fileName: "broken.docx",
        buffer: Buffer.from("not a zip archive"),
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      })
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it("rejects unsupported extensions and MIME types", () => {
    expect(() =>
      validateUploadMetadata({
        fileName: "malware.exe",
        sizeBytes: 120,
        mimeType: "application/x-msdownload",
      })
    ).toThrow(UnsupportedMediaTypeError);

    expect(() =>
      validateUploadMetadata({
        fileName: "notes.pdf",
        sizeBytes: 120,
        mimeType: "application/pdf",
      })
    ).toThrow(UnsupportedMediaTypeError);

    expect(() =>
      validateUploadMetadata({
        fileName: "sneaky.txt",
        sizeBytes: 120,
        mimeType: "image/png",
      })
    ).toThrow(UnsupportedMediaTypeError);
  });

  it("rejects empty files and files exceeding 2 MB", () => {
    expect(() =>
      validateUploadMetadata({
        fileName: "empty.txt",
        sizeBytes: 0,
        mimeType: "text/plain",
      })
    ).toThrow(BadRequestError);

    expect(() =>
      validateUploadMetadata({
        fileName: "huge.md",
        sizeBytes: MAX_FILE_SIZE_BYTES + 1,
        mimeType: "text/markdown",
      })
    ).toThrow(PayloadTooLargeError);
  });

  it("derives readable titles from filenames", () => {
    expect(deriveTitleFromFilename("Q1_Launch-Plan.docx")).toBe("Q1 Launch Plan");
    expect(deriveTitleFromFilename(".md")).toBe("Untitled Document");
  });
});
