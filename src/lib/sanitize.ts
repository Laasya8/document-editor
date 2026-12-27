const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "h1",
  "h2",
  "h3",
  "h4",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "ul",
  "ol",
  "li",
  "blockquote",
  "code",
  "pre",
  "hr",
  "a",
  "span",
  "mark",
]);

const VOID_TAGS = new Set(["br", "hr"]);
const ALIGNABLE_TAGS = new Set(["p", "h1", "h2", "h3", "h4"]);
const DANGEROUS_CONTENT_TAGS = ["script", "style", "iframe", "object", "embed", "noscript"];

function sanitizeHref(raw: string): string | null {
  const decoded = raw
    .replace(/&amp;/gi, "&")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    .replace(/&#([0-9]+);/g, (_m, dec: string) =>
      String.fromCharCode(parseInt(dec, 10))
    )
    .trim();

  const compact = decoded.replace(/[\u0000-\u0020]+/g, "").toLowerCase();
  if (
    compact.startsWith("http://") ||
    compact.startsWith("https://") ||
    compact.startsWith("mailto:")
  ) {
    return escapeHtml(decoded);
  }
  return null;
}

function sanitizeTextAlignStyle(raw: string): string | null {
  const match = raw.match(/(?:^|;)\s*text-align\s*:\s*(left|center|right|justify)\s*(?:;|$)/i);
  if (!match?.[1]) return null;
  return `text-align:${match[1].toLowerCase()}`;
}

function extractAttr(attrs: string, name: string): string | null {
  const pattern = new RegExp(
    `\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + "`]+))",
    "i"
  );
  const match = attrs.match(pattern);
  if (!match) return null;
  return match[1] ?? match[2] ?? match[3] ?? null;
}

/**
 * Pure, dependency-free allowlist HTML sanitizer (Node 18/20/22 + Edge + Vercel safe).
 * Prevents `ERR_REQUIRE_ESM` issues from `sanitize-html` -> `htmlparser2` on Node 20 runtimes.
 */
export function sanitizeDocumentHtml(html: string): string {
  if (!html) return "<p></p>";

  let input = html;

  // Strip HTML comments
  input = input.replace(/<!--[\s\S]*?-->/g, "");

  // Drop dangerous tags together with their inner contents
  for (const tag of DANGEROUS_CONTENT_TAGS) {
    const pairRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi");
    const openOrSelfRegex = new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi");
    input = input.replace(pairRegex, "").replace(openOrSelfRegex, "");
  }

  // Filter every remaining HTML tag strictly against ALLOWED_TAGS
  const cleaned = input.replace(
    /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g,
    (fullMatch, rawName: string, rawAttrs: string) => {
      const name = rawName.toLowerCase();
      const isClosing = fullMatch.startsWith("</");

      if (!ALLOWED_TAGS.has(name)) {
        return "";
      }

      if (isClosing) {
        return VOID_TAGS.has(name) ? "" : `</${name}>`;
      }

      if (VOID_TAGS.has(name)) {
        return `<${name} />`;
      }

      const safeAttrs: string[] = [];

      if (name === "a") {
        const href = extractAttr(rawAttrs, "href");
        const safeHref = href ? sanitizeHref(href) : null;
        if (safeHref) {
          safeAttrs.push(`href="${safeHref}"`);
        }
        safeAttrs.push('target="_blank"', 'rel="noopener noreferrer"');
      }

      if (ALIGNABLE_TAGS.has(name)) {
        const style = extractAttr(rawAttrs, "style");
        const safeStyle = style ? sanitizeTextAlignStyle(style) : null;
        if (safeStyle) {
          safeAttrs.push(`style="${safeStyle}"`);
        }
      }

      return safeAttrs.length > 0
        ? `<${name} ${safeAttrs.join(" ")}>`
        : `<${name}>`;
    }
  );

  return cleaned.trim() || "<p></p>";
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
