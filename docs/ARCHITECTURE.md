# Draftly — Architecture Notes

## High-Level Flow

```text
Browser (React / TipTap)
  │
  ▼
Next.js App Router (Server Components + Route Handlers)
  ├── Authentication   (src/lib/auth.ts — HMAC-SHA256 HTTP-only cookie)
  ├── Authorization    (src/lib/permissions.ts — centralized RBAC checks)
  ├── Validation       (src/lib/validation.ts — Zod + TipTap JSON allowlist)
  ├── File Importing   (src/lib/import-parser.ts — marked.lexer() AST to TipTap JSON)
  └── Rate Limiting    (src/lib/rate-limit.ts — per-IP login throttling)
  │
  ▼
Prisma ORM (src/lib/prisma.ts)
  │
  ▼
Neon PostgreSQL (users, documents, document_shares)
```

## Database Schema

- **`users`**: `id`, `name`, `email` (unique), `password` (bcrypt hash, 12 rounds), `createdAt`
- **`documents`**: `id`, `title` (`VARCHAR(120)`), `content` (`JSON`), `ownerId` (FK → `users.id` cascade), `version` (int, default 1, incremented on every save), `createdAt`, `updatedAt`. Indexed on `(ownerId, updatedAt DESC)`.
- **`document_shares`**: `id`, `documentId` (FK → `documents.id` cascade), `userId` (FK → `users.id` cascade), `permission` (`VIEWER` | `EDITOR`), `createdAt`, `updatedAt`. Unique constraint on `(documentId, userId)` prevents duplicate shares; indexed on `(userId, updatedAt DESC)`.

## Authorization Matrix (Server-Enforced)

Every document endpoint invokes `getDocumentAccess(documentId, userId)` in `src/lib/permissions.ts`.
If a document does not exist **or** the user has neither ownership nor a share row, the helper returns `null` and the route returns **HTTP 404** so unauthorized callers cannot enumerate document IDs.

| Action | Owner | Editor | Viewer | Unshared |
| --- | :---: | :---: | :---: | :---: |
| View (`GET /documents/:id`) | 200 | 200 | 200 | 404 |
| Edit / Rename (`PATCH /documents/:id`) | 200 | 200 | 403 | 404 |
| Share / List / Revoke (`/documents/:id/share`) | 200/201 | 403 | 403 | 404 |
| Delete (`DELETE /documents/:id`) | 200 | 403 | 403 | 404 |

## Autosave Reliability Design (`EditorWorkspace.tsx`)

1. **800ms debounce** avoids firing a request on every keystroke.
2. **Single-flight sequencing** (`inFlightRef` + `pendingPayloadRef`) ensures only one `PATCH` request runs at a time. Edits made during an in-flight save are merged and flushed immediately once the previous save finishes, eliminating out-of-order overwrites.
3. **Automatic retry** retries failed saves up to 2 times with linear backoff before showing `Save failed` with a manual **Retry** button. Failed payloads are merged back behind newer edits so newer keystrokes always win.
4. **Optimistic conflict detection** passes `baseVersion` on every `PATCH`; the server uses `updateMany({ where: { id, version: baseVersion } })` and returns `409 Conflict` with the latest server document if another session modified the document concurrently.
5. **Flush on leave** warns on `beforeunload` when unsaved edits exist and flushes pending edits with `keepalive: true` on unmount or navigation back to the dashboard.

## Safe File Import Pipeline (`src/lib/import-parser.ts`)

1. Validates extension (`.txt`, `.md`), non-empty content, and max file size (`2 MB`).
2. Plain text is split into paragraph and `hardBreak` TipTap nodes.
3. Markdown is tokenized with `marked.lexer()` (AST-only, no HTML string output). Any raw HTML blocks or inline HTML tags are emitted strictly as literal `text` nodes so untrusted markup can never execute.
4. Resulting TipTap JSON is re-validated against `validateTipTapDocument()` (allowlisted node/mark types, max nesting depth 12, max serialized size 1 MB) before saving to PostgreSQL.

## Security Decisions & Trade-Offs

- **Local bundled fonts (`@fontsource`)** eliminate external font network failures during builds and prevent runtime font layout shifts.
- **Session cookie:** `httpOnly`, `sameSite: "lax"`, `secure: process.env.NODE_ENV === "production"`, signed with HMAC-SHA256 and verified using `crypto.timingSafeEqual`.
- **Login rate limiter:** In-memory per-IP limiter (`20` failed attempts / 15 min) is appropriate for a single-instance MVP; multi-region production should move this to Redis/Upstash.
- **No raw HTML accepted** on either document writes or Markdown imports.

