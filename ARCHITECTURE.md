# Architecture Overview

## Layered Structure

Business logic is decoupled from Next.js route handlers so authorization, sharing, file parsing, and export transformations are directly unit-testable with Vitest:

```text
src/
├── app/
│   ├── page.tsx                  # Authenticated dashboard (My Documents / Shared with Me)
│   ├── login/page.tsx            # One-click demo login page
│   ├── docs/[id]/page.tsx        # Server-authorized editor page (renders 403/404 UI cleanly)
│   └── api/                      # Thin HTTP handlers: auth cookie -> Zod parse -> service call
├── components/                   # Client UI (Navbar, Dashboard, Tiptap Editor, Modals)
└── lib/
    ├── constants.ts              # File limits, allowed extensions/MIME types, defaults
    ├── errors.ts                 # Typed AppError hierarchy mapped to HTTP status codes
    ├── sanitize.ts               # sanitize-html allowlist preventing XSS on uploads & saves
    ├── validation.ts             # Zod schemas for all API request payloads
    └── services/
        ├── repository.ts         # Structural DB interface matching Prisma client methods
        ├── auth.service.ts       # Cookie session resolution & demo user switching
        ├── document.service.ts   # CRUD, duplicate, role resolution, excerpt, import/append
        ├── share.service.ts      # Owner-only share grant, role update, and revocation
        ├── comment.service.ts    # Comments, suggestions, safe apply-on-accept, RBAC
        ├── presence.service.ts   # Serverless-safe heartbeat, active users, typing status
        ├── version.service.ts    # Collaborator-aware snapshots, checkpoints, restore
        ├── diff.service.ts       # Zero-dep block & word-level LCS diff for Version History
        ├── file-parser.service.ts# .txt/.md/.docx validation & HTML conversion
        └── export.service.ts     # HTML -> Markdown / plain text / standalone HTML helpers
```

## Security & Authorization Model

- **Session:** HTTP-only `SameSite=Lax` cookie (`ajaia_session_user_id`), set `Secure` on HTTPS/Vercel.
- **Role Resolution:** Every document read/write resolves the caller's effective role (`OWNER`, `EDITOR`, `VIEWER`, or `null`).
  - `null` → `403 Forbidden`
  - `VIEWER` → read & export allowed; `PATCH`, `POST /import`, `DELETE`, and share management return `403 Forbidden`
  - `EDITOR` → read, edit, import, and export allowed; `DELETE` and share management return `403 Forbidden`
  - `OWNER` → full access including share management and document deletion
- **Sanitization:** All HTML arriving via editor saves or file conversions (`.txt`, `.md`, `.docx`) passes through `sanitizeDocumentHtml()` with an explicit tag/attribute allowlist and safe URL schemes (`http`, `https`, `mailto`).
- **Database Integrity:** `DocumentShare` (`@@unique([documentId, userId])`) and `DocumentPresence` (`@@unique([documentId, userId])`) prevent duplicate rows; `DocumentVersion`, `DocumentComment`, `DocumentShare`, and `DocumentPresence` all cascade cleanly on document/user delete.
- **Comment & Suggestion Rules:** `OWNER`, `EDITOR`, and `VIEWER` can read and post comments/suggestions (unrelated → `403`). Only `OWNER` / `EDITOR` can accept, reject, resolve, or reopen. Only the comment author or document `OWNER` can delete. Accepted suggestions escape replacement text before writing to HTML and record an `"Accepted suggestion"` version snapshot.

## Deliberate Scope Cuts (4-Hour Timebox)

1. **Seeded HTTP-only cookie auth instead of full OAuth/passwords:** Reviewers can test Owner, Editor, Viewer, and Unauthorized flows in seconds using the navbar switcher while keeping real server-side authorization intact.
2. **Debounced auto-save instead of WebSockets/CRDTs (Yjs):** Auto-save (~800ms) with explicit Save and status indicator covers persistence reliably without introducing WebSocket server hosting complexity on Vercel serverless.
3. **HTML storage (sanitized) instead of binary Yjs state:** Keeps Prisma schema simple, human-inspectable, and immediately compatible with `mammoth`, `marked`, and Markdown/HTML export.
4. **Repository interface for unit tests:** Services accept an optional `AppDb` parameter so Vitest tests exercise real service logic and access control boundaries without spinning up Postgres in CI.
5. **Lightweight performance optimizations:** `auth.service.ts` caches demo user metadata for 60s on the production Prisma client to remove repeated session lookup round trips across regions, share/import/page loads run independent queries in parallel, and `ShareModal` applies optimistic updates with rollback on error.

## What I Would Build Next (With 2–4 More Hours)

- **Real-time collaborative editing:** Integrate Yjs + Hocuspocus or Liveblocks for multi-cursor presence and conflict-free concurrent editing.
- **Optimistic concurrency control:** Track `version` integers on `Document` (returning `409 Conflict` on stale concurrent saves across tabs).
- **Full authentication:** Swap demo cookie sessions for Auth.js / Clerk with hashed credentials, verified emails, and invite links for non-registered users.
- **Playwright E2E tests:** Automated browser coverage for login switching, Tiptap formatting persistence across reload, file upload, and share revocation.
- **Server-side rate limiting & object storage:** Add upload rate limits and store original uploaded source files in S3/R2 for audit/re-download.
