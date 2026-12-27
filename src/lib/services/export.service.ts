function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function stripDangerousHtml(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/href\s*=\s*(?:"javascript:[^"]*"|'javascript:[^']*')/gi, 'href="#"')
    .trim();
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function convertInlineHtmlToMarkdown(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<u>([\s\S]*?)<\/u>/gi, "<u>$1</u>")
    .replace(/<mark>([\s\S]*?)<\/mark>/gi, "==$1==")
    .replace(/<(s|strike)>([\s\S]*?)<\/\1>/gi, "~~$2~~")
    .replace(/<code>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(
      /<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,
      (_match, href: string, label: string) => `[${label}](${href})`
    )
    .replace(/<[^>]+>/g, "");
}

export function convertHtmlToPlainText(html: string): string {
  const cleaned = stripDangerousHtml(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h1|h2|h3|h4|blockquote|pre)>/gi, "\n\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "- $1\n")
    .replace(/<hr\s*\/?>/gi, "\n---\n\n")
    .replace(/<[^>]+>/g, "");

  return decodeEntities(cleaned)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function convertHtmlToMarkdown(html: string): string {
  let md = stripDangerousHtml(html);

  md = md.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_m, inner: string) => {
    return `# ${convertInlineHtmlToMarkdown(inner).trim()}\n\n`;
  });
  md = md.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_m, inner: string) => {
    return `## ${convertInlineHtmlToMarkdown(inner).trim()}\n\n`;
  });
  md = md.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_m, inner: string) => {
    return `### ${convertInlineHtmlToMarkdown(inner).trim()}\n\n`;
  });
  md = md.replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, (_m, inner: string) => {
    return `#### ${convertInlineHtmlToMarkdown(inner).trim()}\n\n`;
  });

  md = md.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_m, inner: string) => {
    let index = 1;
    const items = inner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_lm, item: string) => {
      const cleaned = convertInlineHtmlToMarkdown(item).replace(/\n+/g, " ").trim();
      return `${index++}. ${cleaned}\n`;
    });
    return `${items.replace(/<[^>]+>/g, "").trim()}\n\n`;
  });

  md = md.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_m, inner: string) => {
    const items = inner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_lm, item: string) => {
      const cleaned = convertInlineHtmlToMarkdown(item).replace(/\n+/g, " ").trim();
      return `- ${cleaned}\n`;
    });
    return `${items.replace(/<[^>]+>/g, "").trim()}\n\n`;
  });

  md = md.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, inner: string) => {
    const lines = convertInlineHtmlToMarkdown(inner)
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `> ${line}`);
    return `${lines.join("\n")}\n\n`;
  });

  md = md.replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, (_m, inner: string) => {
    return `\`\`\`\n${decodeEntities(inner).trim()}\n\`\`\`\n\n`;
  });

  md = md.replace(/<hr\s*\/?>/gi, "---\n\n");

  md = md.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_m, inner: string) => {
    const converted = convertInlineHtmlToMarkdown(inner).trim();
    return converted ? `${converted}\n\n` : "";
  });

  md = convertInlineHtmlToMarkdown(md);
  md = decodeEntities(md)
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return md;
}

export function buildStandaloneHtmlDocument(title: string, contentHtml: string): string {
  const safeTitle = escapeHtml(title.trim() || "Untitled Document");
  const safeBody = stripDangerousHtml(contentHtml) || "<p></p>";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #f8fafc;
      margin: 0;
      padding: 40px 20px;
      line-height: 1.7;
    }
    article {
      max-width: 760px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 48px 56px;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
    }
    h1 { font-size: 2rem; line-height: 1.25; margin: 0 0 1rem; }
    h2 { font-size: 1.5rem; line-height: 1.3; margin: 1.75rem 0 0.75rem; }
    h3 { font-size: 1.25rem; line-height: 1.35; margin: 1.5rem 0 0.5rem; }
    p { margin: 0 0 1rem; }
    ul, ol { margin: 0 0 1rem; padding-left: 1.5rem; }
    li { margin: 0.25rem 0; }
    hr { border: none; border-top: 1px solid #e2e8f0; margin: 2rem 0; }
    blockquote { border-left: 3px solid #cbd5e1; margin: 1rem 0; padding-left: 1rem; color: #475569; }
    code { background: #f1f5f9; padding: 0.15em 0.35em; border-radius: 4px; font-size: 0.9em; }
    pre { background: #0f172a; color: #f8fafc; padding: 1rem; border-radius: 8px; overflow-x: auto; }
    pre code { background: transparent; padding: 0; color: inherit; }
  </style>
</head>
<body>
  <article>
    ${safeBody}
  </article>
</body>
</html>`;
}

export function slugifyFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "document";
}
