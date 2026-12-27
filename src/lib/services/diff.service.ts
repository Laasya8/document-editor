export type DiffTokenType = "equal" | "add" | "remove";

export interface InlineDiffToken {
  type: DiffTokenType;
  text: string;
}

export interface DocumentBlock {
  tag: "h1" | "h2" | "h3" | "h4" | "p" | "li" | "blockquote" | "pre" | "hr";
  listType?: "ul" | "ol";
  text: string;
}

export type BlockDiffItem =
  | {
      kind: "equal";
      tag: DocumentBlock["tag"];
      listType?: "ul" | "ol";
      text: string;
    }
  | {
      kind: "add";
      tag: DocumentBlock["tag"];
      listType?: "ul" | "ol";
      text: string;
    }
  | {
      kind: "remove";
      tag: DocumentBlock["tag"];
      listType?: "ul" | "ol";
      text: string;
    }
  | {
      kind: "modify";
      tag: DocumentBlock["tag"];
      listType?: "ul" | "ol";
      tokens: InlineDiffToken[];
    };

export interface DocumentDiffSummary {
  blocks: BlockDiffItem[];
  titleTokens: InlineDiffToken[] | null;
  addedWords: number;
  removedWords: number;
  addedLines: number;
  removedLines: number;
  hasChanges: boolean;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function stripTagsToText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
  );
}

/**
 * Extracts readable ordered blocks from Tiptap/sanitized HTML so block-level
 * additions/deletions (extra lines, headings, list items) and inline word edits
 * map cleanly onto a Google Docs-style visual diff.
 */
export function extractDocumentBlocks(html: string): DocumentBlock[] {
  const cleaned = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .trim();

  if (!cleaned) return [];

  const blocks: DocumentBlock[] = [];
  const topLevelRegex =
    /<(h1|h2|h3|h4|p|ul|ol|blockquote|pre)\b[^>]*>([\s\S]*?)<\/\1>|<hr\s*\/?>/gi;

  let match: RegExpExecArray | null;
  let matchedAny = false;

  while ((match = topLevelRegex.exec(cleaned)) !== null) {
    matchedAny = true;
    const rawTag = match[1]?.toLowerCase();

    if (!rawTag) {
      blocks.push({ tag: "hr", text: "───" });
      continue;
    }

    const inner = match[2] ?? "";

    if (rawTag === "ul" || rawTag === "ol") {
      const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      while ((liMatch = liRegex.exec(inner)) !== null) {
        const text = stripTagsToText(liMatch[1] ?? "").replace(/\s+/g, " ").trim();
        blocks.push({ tag: "li", listType: rawTag, text });
      }
      continue;
    }

    if (rawTag === "pre") {
      const codeText = stripTagsToText(inner).trim();
      blocks.push({ tag: "pre", text: codeText });
      continue;
    }

    const tag = rawTag as DocumentBlock["tag"];
    const textWithBreaks = stripTagsToText(inner);
    const lines = textWithBreaks.split("\n");

    for (const line of lines) {
      const normalized = line.replace(/\s+/g, " ").trim();
      // Preserve intentional blank lines only if there are non-empty lines around them
      blocks.push({ tag, text: normalized });
    }
  }

  if (!matchedAny) {
    const fallbackText = stripTagsToText(cleaned).replace(/\s+/g, " ").trim();
    if (fallbackText) {
      blocks.push({ tag: "p", text: fallbackText });
    }
  }

  // Trim trailing empty placeholder paragraphs created by Tiptap ("<p></p>")
  while (
    blocks.length > 0 &&
    blocks[blocks.length - 1]?.tag === "p" &&
    blocks[blocks.length - 1]?.text === ""
  ) {
    blocks.pop();
  }

  return blocks;
}

/**
 * Generic LCS sequence diff returning ordered equal/remove/add ops.
 */
function lcsDiff<T>(
  a: T[],
  b: T[],
  equals: (x: T, y: T) => boolean
): Array<{ type: DiffTokenType; value: T }> {
  const m = a.length;
  const n = b.length;

  // Guard against extreme pathological documents freezing the UI thread
  if (m * n > 250_000) {
    return [
      ...a.map((value) => ({ type: "remove" as const, value })),
      ...b.map((value) => ({ type: "add" as const, value })),
    ];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (equals(a[i]!, b[j]!)) {
        dp[i]![j] = dp[i + 1]![j + 1]! + 1;
      } else {
        dp[i]![j] = Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
      }
    }
  }

  const ops: Array<{ type: DiffTokenType; value: T }> = [];
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    if (equals(a[i]!, b[j]!)) {
      ops.push({ type: "equal", value: b[j]! });
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      ops.push({ type: "remove", value: a[i]! });
      i++;
    } else {
      ops.push({ type: "add", value: b[j]! });
      j++;
    }
  }

  while (i < m) {
    ops.push({ type: "remove", value: a[i]! });
    i++;
  }
  while (j < n) {
    ops.push({ type: "add", value: b[j]! });
    j++;
  }

  return ops;
}

function tokenizeWords(text: string): string[] {
  if (!text) return [];
  return text.match(/\S+|\s+/g) ?? [];
}

function mergeAdjacentTokens(tokens: InlineDiffToken[]): InlineDiffToken[] {
  const merged: InlineDiffToken[] = [];
  for (const token of tokens) {
    if (!token.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.type === token.type) {
      prev.text += token.text;
    } else {
      merged.push({ ...token });
    }
  }
  return merged;
}

export function diffInlineText(prevText: string, nextText: string): InlineDiffToken[] {
  const a = tokenizeWords(prevText);
  const b = tokenizeWords(nextText);
  const ops = lcsDiff(a, b, (x, y) => x === y);
  return mergeAdjacentTokens(ops.map((op) => ({ type: op.type, text: op.value })));
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function blockSimilarity(a: DocumentBlock, b: DocumentBlock): number {
  const wordsA = new Set(a.text.toLowerCase().split(/\s+/).filter(Boolean));
  const wordsB = new Set(b.text.toLowerCase().split(/\s+/).filter(Boolean));
  if (wordsA.size === 0 && wordsB.size === 0) return 1;
  if (wordsA.size === 0 || wordsB.size === 0) return 0;

  let shared = 0;
  for (const word of wordsA) {
    if (wordsB.has(word)) shared++;
  }
  return shared / Math.max(wordsA.size, wordsB.size);
}

/**
 * Computes a complete Google Docs-style diff between `previous` and `current` versions.
 */
export function computeDocumentDiff(
  previous: { title: string; content: string },
  current: { title: string; content: string }
): DocumentDiffSummary {
  const prevTitle = previous.title.trim();
  const nextTitle = current.title.trim();
  const titleTokens =
    prevTitle !== nextTitle ? diffInlineText(prevTitle, nextTitle) : null;

  const prevBlocks = extractDocumentBlocks(previous.content);
  const nextBlocks = extractDocumentBlocks(current.content);

  const rawOps = lcsDiff(
    prevBlocks,
    nextBlocks,
    (a, b) => a.tag === b.tag && a.listType === b.listType && a.text === b.text
  );

  const blocks: BlockDiffItem[] = [];
  let addedWords = 0;
  let removedWords = 0;
  let addedLines = 0;
  let removedLines = 0;

  if (titleTokens) {
    for (const token of titleTokens) {
      if (token.type === "add") addedWords += countWords(token.text);
      if (token.type === "remove") removedWords += countWords(token.text);
    }
  }

  let idx = 0;
  while (idx < rawOps.length) {
    const op = rawOps[idx]!;

    if (op.type === "equal") {
      blocks.push({
        kind: "equal",
        tag: op.value.tag,
        listType: op.value.listType,
        text: op.value.text,
      });
      idx++;
      continue;
    }

    // Group consecutive remove/add runs so modified paragraphs get inline word diffs
    const removedRun: DocumentBlock[] = [];
    const addedRun: DocumentBlock[] = [];

    while (idx < rawOps.length && rawOps[idx]!.type === "remove") {
      removedRun.push(rawOps[idx]!.value);
      idx++;
    }
    while (idx < rawOps.length && rawOps[idx]!.type === "add") {
      addedRun.push(rawOps[idx]!.value);
      idx++;
    }

    const pairCount = Math.min(removedRun.length, addedRun.length);
    for (let k = 0; k < pairCount; k++) {
      const rem = removedRun[k]!;
      const add = addedRun[k]!;
      const canInlineDiff =
        rem.tag !== "hr" &&
        add.tag !== "hr" &&
        rem.text !== "" &&
        add.text !== "" &&
        (rem.tag === add.tag || blockSimilarity(rem, add) >= 0.35);

      if (canInlineDiff) {
        const tokens = diffInlineText(rem.text, add.text);
        for (const token of tokens) {
          if (token.type === "add") addedWords += countWords(token.text);
          if (token.type === "remove") removedWords += countWords(token.text);
        }
        blocks.push({
          kind: "modify",
          tag: add.tag,
          listType: add.listType,
          tokens,
        });
      } else {
        blocks.push({
          kind: "remove",
          tag: rem.tag,
          listType: rem.listType,
          text: rem.text,
        });
        removedLines++;
        removedWords += countWords(rem.text);

        blocks.push({
          kind: "add",
          tag: add.tag,
          listType: add.listType,
          text: add.text,
        });
        addedLines++;
        addedWords += countWords(add.text);
      }
    }

    for (let k = pairCount; k < removedRun.length; k++) {
      const rem = removedRun[k]!;
      blocks.push({
        kind: "remove",
        tag: rem.tag,
        listType: rem.listType,
        text: rem.text,
      });
      removedLines++;
      removedWords += countWords(rem.text);
    }

    for (let k = pairCount; k < addedRun.length; k++) {
      const add = addedRun[k]!;
      blocks.push({
        kind: "add",
        tag: add.tag,
        listType: add.listType,
        text: add.text,
      });
      addedLines++;
      addedWords += countWords(add.text);
    }
  }

  const hasChanges =
    titleTokens !== null ||
    blocks.some((block) => block.kind !== "equal");

  return {
    blocks,
    titleTokens,
    addedWords,
    removedWords,
    addedLines,
    removedLines,
    hasChanges,
  };
}
