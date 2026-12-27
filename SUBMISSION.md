# Submission Overview — Folio

- **Live Application URL:** https://document-editor-blond-delta.vercel.app/
- **Walkthrough Video URL:** https://www.loom.com/share/4d0687f9ed404ebc9051cea75e212b20
- **Repository URL:** https://github.com/Laasya8/document-editor

## Included Deliverables

- **Source Code (`src/`, `prisma/`, `tests/`)**
  - Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS
  - Prisma ORM schema and PostgreSQL configuration (`prisma/schema.prisma`, `.env.example`)
  - Idempotent seed script (`prisma/seed.ts`) with 3 demo accounts and 5 showcase documents (varied permissions, version history, comments, and suggestions)
  - Decoupled service layer (`src/lib/services/`) for auth, documents, sharing, comments/suggestions, presence, version history, visual diffing, file parsing, and exports
- **`README.md`** — Local setup, environment configuration, database push/seed commands, supported upload formats/limits (`.txt`, `.md`, `.docx`, max `2 MB`), demo credentials, test commands, and deployment steps.
- **`ARCHITECTURE.md`** — System structure, security and authorization model, deliberate timebox scope decisions, performance choices, and next-step improvements.
- **`AI_WORKFLOW_NOTE.md`** — Practical summary of AI tools used, where AI accelerated development, what generated output was changed or rejected, and how correctness and UX were verified.
- **`WALKTHROUGH_URL.txt`** — Direct link to the 3–5 minute product and engineering walkthrough video.
- **`SUBMISSION.md`** — This index of included deliverables and implemented functionality.

## Implemented Functionality

### Core Requirements
- **Document Creation & Editing:** Create, inline rename, edit, duplicate, auto-save (~800ms), manual checkpoint save (`Ctrl+S`), reopen, and owner-only delete with confirmation.
- **Rich-Text Formatting (Tiptap):** Headings (Normal, H1–H3), Bold, Italic, Underline, Strikethrough, Highlight, Inline Code, Code Block, Blockquote, Horizontal Rule, Text Alignment (Left / Center / Right), Bulleted & Numbered Lists, and Undo/Redo.
- **File Upload & Import:** Upload `.txt`, `.md`, and `.docx` files (max `2 MB`) to create a new document or append/replace content inside an existing draft, validated on both client and server with `sanitize-html` XSS protection. Limits are stated in both the upload modal UI and `README.md`.
- **Sharing & Access Control:** Owner-only Share modal with email lookup, quick-select seeded accounts, optimistic role updates (`EDITOR` / `VIEWER`), revoke access, and copyable share link. Clear dashboard separation between **My Documents** and **Shared with Me** with role badges and collaborator avatar stacks. Every API route enforces authorization (`403 Forbidden` for unauthorized access, read-only `VIEWER` mutations, and non-owner share/delete/restore actions).
- **Persistence:** PostgreSQL via Prisma ORM (`User`, `Document`, `DocumentShare`, `DocumentVersion`, `DocumentComment`, `DocumentPresence`). Formatted content, shares, versions, comments, and suggestions survive refreshes.

### Additional Product & Polish Features
- **Version History (Google Docs style):** Full-screen split-pane preview with green/red inline and line-level diff highlighting (`Showing changes` toggle), collaborator-aware snapshots, named checkpoints, and reversible restore (`"Before restore"` safety snapshot).
- **Comments & Suggestion Mode:** Threaded comments and replacement suggestions anchored to quoted text; Owners/Editors can accept (safely applying edits and logging a version), reject, resolve, or reopen; authors and Owners can delete.
- **Real-Time Collaboration Indicators:** Serverless-safe heartbeat showing active collaborator avatars, live typing status, open-comment count, and a refresh banner when another session saves newer changes.
- **Export, Print & Workspace UX:** Export to Markdown (`.md`, `Ctrl+Shift+S`), standalone HTML (`.html`), Plain Text (`.txt`), Copy as Markdown, clean Print/Save as PDF (`Ctrl+P`), Focus Mode, Light/Dark theme toggle, toast notifications, reading-stats popover, search (`/`), sort, and Grid/List dashboard views.

## Verification Summary

- `npx prisma validate` — Schema valid
- `npm test` — 8 Vitest suites, 33/33 tests passing
- `npm run typecheck` — Passed with zero errors
- `npm run lint` — Passed with zero ESLint warnings or errors
- `npx next build` — Production build succeeded across all pages and API routes
- Live demo deployment requires no extra reviewer setup beyond opening the live URL and selecting a seeded account.
