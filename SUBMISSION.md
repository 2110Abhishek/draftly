# Draftly — Assignment Submission

**Role:** AI-Native Full Stack Product Engineer — Ajaia LLC Technical Assignment  
**Product:** Draftly — *"Your ideas deserve a workspace."*

## Links

- **Live Application:** https://draftly-bvrn.vercel.app
- **Walkthrough Video:** https://drive.google.com/file/d/1Lz39pppzeNJ1-M5yoawe7T5W97shrfDJ/view?usp=sharing

## Demo Accounts

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| Owner demo | Abhishek | `abhishek@draftly.demo` | `Draftly@123` |
| Collaborator demo | Reviewer | `reviewer@draftly.demo` | `Draftly@123` |

## What Was Built (PRD v1.0 MVP)

- **Authentication:** Email/password login with `bcryptjs` hashes, HMAC-SHA256 signed HTTP-only cookies (`timingSafeEqual`), 7-day session expiration, logout, per-IP login rate limiting, and `HTTP 401` enforcement on protected APIs.
- **Dashboard:** Parallel-loaded **My Documents** and **Shared With Me** lists, search, sort, rename modal, owner-only delete confirmation, and loading/empty/error states.
- **Rich-Text Editor:** TipTap editor supporting Bold, Italic, Underline, Heading 1, Heading 2, Bullet list, Numbered list, Undo, and Redo, with active formatting state reflection and TipTap JSON persistence in Neon PostgreSQL.
- **Reliable Autosave:** 800ms debounce, single-flight request sequencing, automatic retries with backoff, manual retry button, optimistic version conflict detection (`HTTP 409`), and flush on navigation/unload.
- **Safe File Import:** `.txt` and `.md` (≤ 2 MB) converted into validated TipTap JSON via `marked.lexer()` AST tokenization — raw HTML is never trusted or executed. Rejects empty, oversized, and unsupported files.
- **Document Sharing & Permissions:** Owner-only sharing with `VIEWER` (read-only) and `EDITOR` (read/write/rename) permissions, upsert deduplication, live permission updates, and access revocation. Backend returns `404` for unshared/missing docs and `403` for unauthorized mutations.

## Architecture & Verification

- **Stack:** Next.js 15 (App Router), React 19, TypeScript (strict), TipTap, Prisma ORM, Neon PostgreSQL, Zod, Lucide React, Vitest, Vercel.
- **Automated Tests:** **27/27 passing** across 5 suites (`npm run test`):
  - `tests/permissions.test.ts` (6 tests)
  - `tests/validation.test.ts` (4 tests)
  - `tests/import-parser.test.ts` (5 tests)
  - `tests/auth.test.ts` (4 tests)
  - `tests/api-routes.test.ts` (8 integration tests)
- **Checks Verified:** `npm run typecheck`, `npm run lint`, `npx next build`, live unauthenticated `401` check, Neon DB schema sync & seed, and live Vercel deployment.

## Documentation

- [README.md](README.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md)
- [docs/VIDEO_WALKTHROUGH.md](docs/VIDEO_WALKTHROUGH.md)

