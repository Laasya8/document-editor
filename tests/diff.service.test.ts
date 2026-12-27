import { describe, expect, it } from "vitest";
import { computeDocumentDiff, diffInlineText } from "@/lib/services/diff.service";

describe("diff.service — Google Docs-style Visual Diff", () => {
  it("highlights exact inline word additions and deletions inside a sentence", () => {
    const tokens = diffInlineText(
      "Ship the fast editor today",
      "Ship the collaborative editor tomorrow"
    );

    const added = tokens
      .filter((t) => t.type === "add")
      .map((t) => t.text.trim())
      .filter(Boolean);
    const removed = tokens
      .filter((t) => t.type === "remove")
      .map((t) => t.text.trim())
      .filter(Boolean);

    expect(added).toEqual(["collaborative", "tomorrow"]);
    expect(removed).toEqual(["fast", "today"]);
  });

  it("detects added extra lines, deleted lines, and modified paragraphs", () => {
    const diff = computeDocumentDiff(
      {
        title: "Launch Plan",
        content: `
          <h1>Launch Plan</h1>
          <p>Keep the scope small.</p>
          <p>Remove this old line.</p>
        `,
      },
      {
        title: "Launch Plan v2",
        content: `
          <h1>Launch Plan</h1>
          <p>Keep the scope focused and small.</p>
          <p>Brand new line added here.</p>
          <p>Another extra paragraph.</p>
        `,
      }
    );

    expect(diff.hasChanges).toBe(true);
    expect(diff.titleTokens).not.toBeNull();
    expect(diff.titleTokens?.some((t) => t.type === "add" && t.text.includes("v2"))).toBe(true);

    expect(diff.blocks.some((b) => b.kind === "equal" && b.text === "Launch Plan")).toBe(true);
    expect(
      diff.blocks.some(
        (b) =>
          b.kind === "modify" &&
          b.tokens.some((t) => t.type === "add" && t.text.includes("focused"))
      )
    ).toBe(true);
    expect(
      diff.blocks.some((b) => b.kind === "add" && b.text === "Another extra paragraph.")
    ).toBe(true);
    expect(diff.addedWords).toBeGreaterThan(0);
    expect(diff.removedWords).toBeGreaterThan(0);
  });

  it("detects removed list items cleanly", () => {
    const diff = computeDocumentDiff(
      {
        title: "Checklist",
        content: "<ul><li>Step one</li><li>Step two</li></ul>",
      },
      {
        title: "Checklist",
        content: "<ul><li>Step one</li></ul>",
      }
    );

    expect(diff.removedLines).toBe(1);
    expect(diff.blocks.some((b) => b.kind === "remove" && b.text === "Step two")).toBe(true);
  });

  it("reports zero changes for identical revisions", () => {
    const diff = computeDocumentDiff(
      { title: "Same", content: "<p>Identical text.</p>" },
      { title: "Same", content: "<p>Identical text.</p>" }
    );

    expect(diff.hasChanges).toBe(false);
    expect(diff.addedWords).toBe(0);
    expect(diff.removedWords).toBe(0);
    expect(diff.titleTokens).toBeNull();
  });
});
