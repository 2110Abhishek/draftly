# Draftly

> Your ideas deserve a workspace.

Draftly is a lightweight collaborative document management platform built against the **Draftly Complete Product Requirements Document (PRD v1.0)**. It supports rich-text editing with reliable autosave, safe `.txt`/`.md` file importing, cross-user document sharing, and strict server-side access control backed by Neon PostgreSQL and Prisma.

## Tech Stack

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript (strict)
- **Styling:** Custom CSS design system (`DM Sans` UI font + `Inter` editor font, bundled locally via `@fontsource`)
- **Rich-text editor:** TipTap (`StarterKit`, `Underline`, `Placeholder`)
- **Backend:** Next.js Route Handlers
- **Database & ORM:** Neon PostgreSQL + Prisma
- **Validation:** Zod (including strict TipTap JSON allowlist validation)
- **Authentication:** Signed HTTP-only cookie (`HMAC-SHA256` with `timingSafeEqual`) + `bcryptjs`
- **Icons:** Lucide React
- **Testing:** Vitest
- **Deployment:** Vercel

## Core Features (MVP)

- **Authentication:** Email/password sign-in, session persistence across reloads, logout, rate limiting on failed logins, HTTP 401 enforcement on protected APIs.
- **Dashboard:** Parallel loading of **My Documents** and **Shared With Me**, search & sort, inline rename modal, owner-only delete confirmation, empty/loading/error states.
- **Rich-Text Editor:** Bold, Italic, Underline, Heading 1, Heading 2, Bullet list, Numbered list, Undo, Redo, with active toolbar state reflection and TipTap JSON persistence.
- **Reliable Autosave:** 800ms debounce, serialized single-flight request sequencing, automatic retries with backoff, manual retry on failure, optimistic version conflict detection (`HTTP 409`), and flush on navigation/unload.
- **Safe File Import:** `.txt` and `.md` up to 2 MB. Uses `marked.lexer()` to convert Markdown tokens into validated TipTap JSON — raw HTML is never trusted or rendered.
- **Document Sharing:** Owner-only sharing with `VIEWER` (read-only) and `EDITOR` (read/write/rename) permissions, upsert deduplication, live permission updates, and access revocation.
- **Security-First Backend:** Centralized permission checks (`src/lib/permissions.ts`), returning `404` for inaccessible/unshared documents (no existence leak) and `403` for unauthorized mutations.

## Demo Accounts

Seeded via `npm run db:seed`:

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| Owner demo | Abhishek | `abhishek@draftly.demo` | `Draftly@123` |
| Collaborator demo | Reviewer | `reviewer@draftly.demo` | `Draftly@123` |

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your Neon PostgreSQL URLs and a 32+ character `SESSION_SECRET`:
   ```bash
   DATABASE_URL="postgresql://..."
   DIRECT_URL="postgresql://..."
   SESSION_SECRET="generate-with-crypto-randomBytes-32"
   ```
   Generate a secure secret:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. **Push schema & seed demo accounts:**
   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```

4. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Run `prisma generate` and build production bundle |
| `npm run start` | Start production server |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
| `npm run test` | Run Vitest unit and API integration tests |
| `npm run db:push` | Push Prisma schema to PostgreSQL |
| `npm run db:seed` | Seed demo users and sample documents |

## API Endpoints

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public | Authenticate & set signed HTTP-only cookie |
| `POST` | `/api/auth/logout` | Public | Clear session cookie |
| `GET` | `/api/auth/me` | Authenticated | Return current session user |
| `GET` | `/api/users` | Authenticated | List other registered users (for sharing) |
| `GET` | `/api/documents` | Authenticated | List owned & shared documents |
| `POST` | `/api/documents` | Authenticated | Create a document |
| `POST` | `/api/documents/import` | Authenticated | Import `.txt` / `.md` file into a new document |
| `GET` | `/api/documents/:id` | Owner / Editor / Viewer | Retrieve document (`404` if unauthorized) |
| `PATCH` | `/api/documents/:id` | Owner / Editor | Update title/content (`403` for Viewer, `409` on version conflict) |
| `DELETE` | `/api/documents/:id` | Owner | Delete document and cascade shares (`403` for non-owners) |
| `GET` | `/api/documents/:id/share` | Owner | List document shares |
| `POST` | `/api/documents/:id/share` | Owner | Create or update share (`VIEWER` / `EDITOR`) |
| `DELETE` | `/api/documents/:id/share?userId=...` | Owner | Revoke a user's access |

## Deployment (Vercel + Neon)

1. Push the repository to GitHub and import it into Vercel.
2. Add environment variables in Vercel Project Settings:
   - `DATABASE_URL` (Neon pooled URL)
   - `DIRECT_URL` (Neon direct URL)
   - `SESSION_SECRET` (random 32+ byte hex string)
3. Apply the database schema and seed demo users against your Neon database:
   ```bash
   npx prisma db push
   npx prisma db seed
   ```
4. Redeploy / verify the production URL with both demo accounts.

## Documentation

- [Architecture Notes](docs/ARCHITECTURE.md)
- [AI-Native Development Workflow](docs/AI_WORKFLOW.md)

