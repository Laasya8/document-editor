import { describe, expect, it } from "vitest";
import {
  buildStandaloneHtmlDocument,
  convertHtmlToMarkdown,
  convertHtmlToPlainText,
  slugifyFilename,
} from "@/lib/services/export.service";

describe("export.service — Markdown & HTML Export", () => {
  it("converts rich HTML into clean Markdown", () => {
    const html = `
      <h1>Launch Brief</h1>
      <p>Ship <strong>fast</strong> and <em>clean</em>.</p>
      <ul>
        <li>Item one</li>
        <li>Item two</li>
      </ul>
      <ol>
        <li>First step</li>
        <li>Second step</li>
      </ol>
    `;

    const md = convertHtmlToMarkdown(html);
    expect(md).toContain("# Launch Brief");
    expect(md).toContain("Ship **fast** and *clean*.");
    expect(md).toContain("- Item one");
    expect(md).toContain("1. First step");
    expect(md).toContain("2. Second step");
  });

  it("builds a sanitized standalone HTML document", () => {
    const output = buildStandaloneHtmlDocument(
      'My <Draft>',
      '<p>Hello</p><script>alert(1)</script>'
    );

    expect(output).toContain("<title>My &lt;Draft&gt;</title>");
    expect(output).toContain("<p>Hello</p>");
    expect(output).not.toContain("<script>");
  });

  it("slugifies titles safely for download filenames", () => {
    expect(slugifyFilename("Q1 Product Launch Brief!")).toBe(
      "q1-product-launch-brief"
    );
    expect(slugifyFilename("   ")).toBe("document");
  });

  it("converts rich HTML to clean plain text and preserves highlight in Markdown", () => {
    const html = `<h1>Summary</h1><p>Key <mark>highlighted</mark> text.</p><ul><li>First</li><li>Second</li></ul>`;
    expect(convertHtmlToMarkdown(html)).toContain("==highlighted==");

    const text = convertHtmlToPlainText(html);
    expect(text).toContain("Summary");
    expect(text).toContain("Key highlighted text.");
    expect(text).toContain("- First");
    expect(text).not.toContain("<");
  });
});
