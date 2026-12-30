# AI-Native Development Workflow

This document tracks how AI assistance was used to implement Draftly against the **Draftly Complete Product Requirements Document (PRD v1.0)**, following Section 14 of the PRD.

## Tools Used

- **Antigravity (Gemini)** — Architecture reconciliation, full-stack scaffolding, API route implementation, TipTap editor & autosave engine, UI styling, automated Vitest suite, and documentation.
- **PRD Source Document** — `Draftly_Complete_Product_Requirements_Document.docx` (provided by project author as the single source of truth).

## Key Engineering Decisions & Human Review Checklist

| Area | Implementation Choice | Verification |
| --- | --- | --- |
| Authorization | Centralized in `src/lib/permissions.ts`; `getDocumentAccess` returns `null` (HTTP 404) for both missing and unshared documents to prevent existence leaks. | Covered by unit tests (`tests/permissions.test.ts`) and route tests (`tests/api-routes.test.ts`). |
| Session security | Signed HTTP-only cookies using HMAC-SHA256 + `crypto.timingSafeEqual`, `sameSite: "lax"`, `secure` in production, 7-day expiry. | Covered by unit tests (`tests/auth.test.ts`). |
| TipTap JSON validation | Allowlist-based recursive validator (`src/lib/validation.ts`) checking node types, mark types, heading levels, nesting depth, and byte size. | Covered by unit tests (`tests/validation.test.ts`). |
| Markdown import XSS safety | Used `marked.lexer()` AST tokenization instead of `marked.parse()` HTML rendering; raw HTML tokens are downgraded to literal text nodes. | Covered by unit tests (`tests/import-parser.test.ts`). |
| Autosave race conditions | Implemented single-flight `inFlightRef` + `pendingPayloadRef` queue, automatic retry, and `baseVersion` conflict detection (`HTTP 409`). | Tested via `PATCH` conflict integration test; manually verify concurrent tab edits after DB setup. |
| Bundle reliability | Used `@fontsource/dm-sans` and `@fontsource/inter` instead of runtime Google Fonts fetches so offline builds succeed cleanly. | Verify via `npm run build`. |

## Manual Verification Before Submission

Once `.env` is configured with your Neon PostgreSQL credentials and demo accounts are seeded (`npm run db:push && npm run db:seed`), complete the 20-item checklist in PRD Section 12.3 before recording the walkthrough video and submitting the deployed Vercel URL.

