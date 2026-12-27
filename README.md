# Folio

A lightweight collaborative document editor inspired by Google Docs, built for the Ajaia LLC full-stack take-home assignment.

- **Live Demo:** https://document-editor-blond-delta.vercel.app/
- **Walkthrough Video:** https://www.loom.com/share/4d0687f9ed404ebc9051cea75e212b20
- **Source Code:** https://github.com/Laasya8/document-editor

## Features

- **Demo Auth & 1-Click Account Switcher:** Seeded login page plus a navbar dropdown to switch instantaneously between Owner, Editor, and Viewer accounts.
- **Document Dashboard:** Clean separation between **My Documents** and **Shared with Me**, ownership/role badges (`Owner`, `Editor`, `Viewer`), overlapping collaborator avatar stacks, title search (`/` shortcut), sort dropdown (*Last updated*, *Title A–Z*, *Date created*), **Grid ↔ List** view toggle, duplicate (*Make a copy*), import, and owner-only deletion.
- **Rich-Text Editor (Tiptap):** Bold, Italic, Underline, Strikethrough, Highlight, Inline Code, Code Block, Blockquote, Horizontal Rule, Text Alignment (Left/Center/Right), Headings (Normal, H1–H3), Bulleted & Numbered Lists, Undo/Redo, inline rename, debounced auto-save (~800ms), `Ctrl+S` manual checkpoint save, dynamic tab title, live status indicator (`Saving…`, `Saved`, `Error saving`), Focus Mode, and reading-stats popover.
- **Comments & Suggestion Mode:** Slide-over panel for threaded comments and inline replacement suggestions (quote selected text), with Owner/Editor **Accept / Reject / Resolve / Reopen**, live editor application on accept, and author/owner-only deletion.
- **Real-Time Collaboration Indicators:** Serverless-safe heartbeat showing active collaborator avatars, pulsing typing status (`editing…`), live open-comment counts, and a refresh banner when another session saves newer changes.
- **Validated File Upload & Import:** Upload `.txt`, `.md`, and `.docx` files (max **2 MB**) to create a new document or append/replace content inside an existing document. All HTML output is sanitized server-side with `sanitize-html`.
- **Sharing & Role-Based Access Control:** Owner-only Share modal with quick-select suggestions for seeded users, optimistic role updates (`EDITOR` / `VIEWER`), revoke access, and one-click **Copy link**. Strict authorization enforced on every API route (`403 Forbidden` for unauthorized/read-only mutations).
- **Version History (Google Docs style):** Full-screen split-pane diff preview + timeline drawer with green/red inline & line-level changes (`Showing changes` toggle), immediate snapshots whenever another user edits, rolling 2-minute same-user autosaves, labeled checkpoints, and reversible **Restore this version** (`"Before restore"` safety snapshot). Viewers can inspect history in read-only mode.
- **Export & Themes:** Export to **Markdown (`.md`)** (`Ctrl+Shift+S`), standalone **HTML (`.html`)**, **Plain Text (`.txt`)**, **Copy as Markdown**, and clean **Print / Save as PDF** (`Ctrl+P`), plus **Light / Dark mode** and toast notifications.

## Tech Stack

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
- **Styling:** Tailwind CSS
- **Rich-Text Editor:** Tiptap (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-underline`, `@tiptap/extension-placeholder`)
- **Database & ORM:** Prisma ORM + PostgreSQL
- **Validation:** Zod
- **File Parsing:** `mammoth` (`.docx`), `marked` (`.md`), native UTF-8 parser (`.txt`)
- **Sanitization:** `sanitize-html`
- **Testing:** Vitest
- **Icons:** `lucide-react`

## Seeded Demo Users

| Name | Email | Pre-Seeded Access |
| :--- | :--- | :--- |
| **Alice Chen** | `alice@ajaia.dev` | Owns *Kyoto Autumn Trip Plan* (shared: Bob `EDITOR`, Carol `VIEWER`) & *Spring Reading List* (Private) · `EDITOR` on *Home Office Desk Upgrade* · `VIEWER` on *Weekend Sourdough Formula* |
| **Bob Patel** | `bob@ajaia.dev` | Owns *Weekend Sourdough Formula* (shared: Alice `VIEWER`) & *Terminal Shortcuts Cheatsheet* (shared: Carol `EDITOR`) · `EDITOR` on *Kyoto Autumn Trip Plan* & *Home Office Desk Upgrade* |
| **Carol Reyes** | `carol@ajaia.dev` | Owns *Home Office Desk Upgrade* (shared: Alice & Bob `EDITOR`) · `EDITOR` on *Terminal Shortcuts Cheatsheet* · `VIEWER` on *Kyoto Autumn Trip Plan* |

No password is required — click any account on `/login` or use the **Switch Demo User** dropdown in the top navbar.

## Supported File Uploads

- **Extensions:** `.txt`, `.md`, `.docx`
- **Maximum size:** `2 MB`
- Validation is enforced on both client and server (extension, MIME type, non-empty check, max size, and safe HTML sanitization).

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and set `DATABASE_URL` to your PostgreSQL instance (Neon, Supabase, Docker, or local Postgres):
   ```bash
   cp .env.example .env
   ```

3. **Push schema (or run migrations) & seed sample data:**
   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
   *(For production migration history, use `npx prisma migrate dev --name init` locally and `npx prisma migrate deploy` on deployment.)*

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Running Tests & Checks

```bash
npm test          # Run Vitest unit & service-layer tests
npm run typecheck # Verify strict TypeScript types
npm run lint      # Run ESLint
npm run build     # Generate Prisma client + build production bundle
```

Tests use an in-memory Prisma-compatible repository (`tests/helpers/mock-db.ts`) so they run fast and deterministically without requiring a live PostgreSQL server.

## Deployment (Vercel + Neon/Supabase)

1. Provision a PostgreSQL database on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy its pooled `DATABASE_URL`.
2. Import this repository into **Vercel** and add `DATABASE_URL` in **Project Settings → Environment Variables**.
3. The `build` script runs `prisma generate && next build` automatically.
4. Once your database is reachable, push the schema and seed demo users once:
   ```bash
   DATABASE_URL="your-production-url" npx prisma db push
   DATABASE_URL="your-production-url" npm run db:seed
   ```
