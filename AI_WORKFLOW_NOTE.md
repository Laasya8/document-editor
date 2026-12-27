# AI-Native Workflow Note

**Tools I used**
- **Gemini Neon** for breaking down the requirements, scoping what actually mattered in a 4-hour timebox, and structuring prompts.
- **Antigravity IDE (Gemini Helium)** for scaffolding, writing code, refactoring, and running tests directly inside the project.

**Where AI actually saved time**
- Getting the core setup done quickly — Next.js App Router, Prisma schema, Zod validation, Tiptap editor, and keeping API routes separate from the service layer so everything stayed easy to test.
- Writing repetitive pieces like the API handlers, upload validation, export helpers, and the initial Vitest tests (including a small helper that builds a real `.docx` buffer so `mammoth` gets tested properly).
- Building the Version History diff view and polishing smaller UI details like dark mode, print styles, and dashboard layouts.

**What I changed or pushed back on**
- **Version history logic:** The first version AI wrote skipped autosaves inside a 2-minute window even when a *different* user edited the doc. Switching from Alice to Bob literally hid Bob's change. I changed it so a new snapshot is always created when the editor switches or after a labeled checkpoint, while same-user autosaves update in place.
- **Keeping deployment simple:** Instead of spinning up a separate real-time socket server that wouldn't fit nicely on Vercel, I went with a simple DB-backed presence heartbeat so active users, typing status, and stale-tab warnings all work reliably with zero extra infra.
- **Performance:** Sharing, duplicating, and switching demo users felt slow at first because of back-to-back Neon queries. I added a short in-memory cache for demo users, ran independent queries in parallel, and added optimistic UI updates so clicks feel instant.
- **Bundling & edge cases:** Moved `sanitize-html` out of the client-side export file, caught a filename bug where `.md` wasn't treated as empty, fixed `Ctrl+S` triggering the browser's save-webpage dialog instead of saving the doc, and synced the browser tab title to the document name.
- **Naming & demo content:** Dropped the generic "Ajaia Docs" name and filler docs — renamed it to **Folio** and replaced the samples with normal everyday docs that actually show off permissions, comments, suggestions, and history.

**How I verified everything**
- Ran `npm test` (8 files, 33 tests passing), `tsc --noEmit`, `npm run lint`, and a clean `next build` after clearing `.next`.
- Tested every role flow manually across separate browser windows with Neon connected — Owner, Editor, Viewer read-only locks, `403` access blocks, file imports/exports, Version History diffs, suggestion accept/reject, `Ctrl+S`, light/dark mode, and print-to-PDF.
