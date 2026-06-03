# Tasks — Infrastructure & Project Setup

**Number:** TASKS-001
**Date:** 2026-06-01
**Status:** Draft
**Source Stories:** docs/stories/stories-epic-1-infra.md (STORIES-001)
**Total tasks:** 18

> All foundational tasks required to bootstrap the Nx monorepo, Fastify API with Clerk JWT auth, Prisma schema, Dockerised Railway deployment, and Next.js frontend with Clerk session middleware — no product features delivered here, only the platform every subsequent epic depends on.

---

## Story: INFRA-001 — Scaffold Nx monorepo with web and api apps

### INFRA-001-T1 — Initialise Nx workspace with Next.js and Node apps

**Story:** INFRA-001 — Scaffold Nx monorepo with web and api apps
**Type:** Infra
**Status:** Ready

#### What to implement
Run `npx create-nx-workspace@latest ai-bid-assistant --preset=empty` then add `apps/web` using `nx generate @nx/next:app web` and `apps/api` using `nx generate @nx/node:app api --framework=fastify`. Commit the generated `nx.json`, `package.json` (root workspace), `apps/web/project.json`, and `apps/api/project.json`. Ensure TypeScript strict mode is enabled in the root `tsconfig.base.json` and in each app's local `tsconfig.json`. Do not add any business logic — the goal is a clean, buildable scaffold.

#### Done when
`npx nx build web` and `npx nx build api` both complete successfully from the repo root with zero TypeScript errors, and the Nx affected graph correctly isolates `apps/web` changes from `apps/api`.

#### Blocked by
None

---

### INFRA-001-T2 — Create shared `libs/types` package importable as `@repo/types`

**Story:** INFRA-001 — Scaffold Nx monorepo with web and api apps
**Type:** Shared Types
**Status:** Ready

#### What to implement
Run `nx generate @nx/js:lib types --directory=libs/types --importPath=@repo/types --strict`. The generated library should contain only TypeScript type/interface definitions — no runtime code. Add a placeholder export in `libs/types/src/index.ts` (e.g., `export type Placeholder = Record<string, never>;`) to confirm the package resolves. Update `tsconfig.base.json` path mappings to include `"@repo/types": ["libs/types/src/index.ts"]`. Verify the path alias resolves in both `apps/web` and `apps/api` by adding a test import, then removing it.

#### Done when
`npx nx build types` succeeds, and adding `import type { Placeholder } from '@repo/types'` to a file in both `apps/web` and `apps/api` compiles without errors.

#### Blocked by
None

---

### INFRA-001-T3 — Add `.env.example` files for both apps

**Story:** INFRA-001 — Scaffold Nx monorepo with web and api apps
**Type:** Infra
**Status:** Ready

#### What to implement
Create `apps/api/.env.example` documenting the following variables with placeholder values and inline comments: `PORT`, `DATABASE_URL`, `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`. Create `apps/web/.env.example` documenting: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_API_URL`. Add a root `.gitignore` entry ensuring `.env` and `.env.local` files are never committed. Add a note in each `.env.example` that the actual values must be obtained from Railway (API) and Vercel/Clerk dashboard (web).

#### Done when
Both `.env.example` files are committed to the repository, `.env` and `.env.local` are listed in `.gitignore`, and `git status` shows no tracked secrets.

#### Blocked by
None

---

### INFRA-001-T4 — Write root `README.md`

**Story:** INFRA-001 — Scaffold Nx monorepo with web and api apps
**Type:** Docs
**Status:** Ready

#### What to implement
Create a root `README.md` covering: project description (one paragraph), tech stack (Nx, Next.js, Fastify, Prisma, Clerk, Railway), repository structure (apps/web, apps/api, libs/types), prerequisites (Node version, pnpm), local dev setup steps (clone → copy `.env.example` → `pnpm install` → `pnpm nx serve api` / `pnpm nx dev web`), and a link to `.env.example` files for environment variable reference.

#### Done when
`README.md` exists at the repository root, covers all sections above, and renders correctly on GitHub.

#### Blocked by
INFRA-001-T3 (`.env.example` files must exist before they can be referenced)

---

## Story: INFRA-002 — Bootstrap Fastify API service with health endpoint

### INFRA-002-T1 — Implement Fastify server entrypoint with pino logging

**Story:** INFRA-002 — Bootstrap Fastify API service with health endpoint
**Type:** Backend
**Status:** Ready

#### What to implement
Create `apps/api/src/main.ts` as the server entrypoint. Initialise a Fastify instance with `logger: { level: 'info' }` (pino JSON logger — no additional logging library). Read `PORT` from `process.env.PORT` falling back to `3001`. Call `fastify.listen({ port, host: '0.0.0.0' })`. Register a startup validation step: if any required environment variable is missing (`DATABASE_URL`, `CLERK_SECRET_KEY`), log a fatal error and call `process.exit(1)` before binding to the port. Structure routes using `fastify.register()` with a `healthPlugin` from `apps/api/src/plugins/health.ts`.

#### Done when
`npx nx serve api` starts without errors, logs JSON to stdout, and `curl http://localhost:3001/health` returns `{"status":"ok"}` with HTTP 200.

#### Blocked by
None

---

### INFRA-002-T2 — Configure ajv strict schema validation on Fastify

**Story:** INFRA-002 — Bootstrap Fastify API service with health endpoint
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/main.ts`, pass `ajv: { customOptions: { strict: true, allErrors: true } }` to the Fastify constructor to enable strict ajv mode. Add a dummy test route (can be removed after verification) in `apps/api/src/plugins/health.ts` that uses a JSON schema with `additionalProperties: false` and a required field. Verify that posting a malformed payload to this route returns HTTP 400 with a JSON body containing a `message` property describing the validation error. Then remove the test route, keeping only the ajv configuration.

#### Done when
Sending a POST request with a missing required field to any route that has an ajv body schema returns HTTP 400 with a `message` field in the response body — confirmed manually with curl or a REST client.

#### Blocked by
None

---

## Story: INFRA-003 — Integrate Clerk JWT middleware into Fastify

### INFRA-003-T1 — Implement Clerk JWT verification Fastify plugin

**Story:** INFRA-003 — Integrate Clerk JWT middleware into Fastify
**Type:** Backend
**Status:** Ready

#### What to implement
Create `apps/api/src/plugins/clerk-auth.ts` exporting a Fastify plugin. Inside the plugin, register an `onRequest` hook that reads the `Authorization` header, extracts the Bearer token, and calls `verifyToken(token, { secretKey: process.env.CLERK_SECRET_KEY })` from `@clerk/backend`. If verification succeeds, decorate the request with `request.clerkUserId = payload.sub`. If the header is missing or `verifyToken` throws, reply with HTTP 401 `{ "error": "Unauthorized" }` and return. Install `@clerk/backend` in `apps/api` via the workspace package manager.

#### Done when
A `curl` request to any protected route without a valid JWT returns HTTP 401, and a request with a valid Clerk JWT reaches the route handler with `request.clerkUserId` populated with the correct Clerk user ID.

#### Blocked by
None

---

### INFRA-003-T2 — Exclude `/health` from Clerk JWT validation

**Story:** INFRA-003 — Integrate Clerk JWT middleware into Fastify
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/plugins/clerk-auth.ts`, add logic to skip the JWT check when `request.url === '/health'` (or use a route prefix allowlist). Ensure the `clerk-auth` plugin is registered globally on the Fastify instance before any protected route plugins, but explicitly bypasses the health endpoint. Add Fastify TypeScript type augmentation in `apps/api/src/types/fastify.d.ts` to declare `clerkUserId: string` on the `FastifyRequest` interface so TypeScript route handlers can access it without a cast.

#### Done when
`GET /health` returns HTTP 200 without any `Authorization` header, and `GET /health` still returns 200 when an invalid token is provided — confirming the endpoint is genuinely excluded from auth.

#### Blocked by
None

---

## Story: INFRA-004 — Define Prisma schema and run initial migration

### INFRA-004-T1 — Define Prisma schema with all MVP models

**Story:** INFRA-004 — Define Prisma schema and run initial migration
**Type:** DB
**Status:** Ready

#### What to implement
Create `apps/api/prisma/schema.prisma`. Define the `datasource db` block pointing to `env("DATABASE_URL")`. Define the `generator client` block using `provider = "prisma-client-js"`. Define the following models: `User` (`id`, `clerkId @unique`, `createdAt`, `updatedAt`, relations to `ServiceItem[]` and `Proposal[]`); `ServiceItem` (`id`, `userId`, `name`, `description?`, `basePrice Decimal`, `currency String @default("PLN")`, `active Boolean @default(true)`, `createdAt`, `updatedAt`); `Proposal` (`id`, `userId`, `clientName`, `date DateTime`, `description?`, `status ProposalStatus @default(DRAFT)`, `createdAt`, `updatedAt`, `lines ProposalLine[]`); `ProposalLine` (`id`, `proposalId`, `serviceItemId?`, `name`, `basePrice Decimal`, `overridePrice Decimal?`, `quantity Int @default(1)`, `createdAt`, `updatedAt`). Define `enum ProposalStatus { DRAFT SENT ACCEPTED REJECTED EXPIRED }`. Configure `onDelete: Cascade` on `ProposalLine.proposalId` FK per ADR-002 (PROP-008 requirement).

#### Done when
`npx prisma validate` passes with zero errors against the schema file.

#### Blocked by
None — decision: PLN only, hardcoded. The `currency String @default("PLN")` field is kept as an internal implementation detail and is never exposed in the API or UI.

---

### INFRA-004-T2 — Run initial Prisma migration and generate client

**Story:** INFRA-004 — Define Prisma schema and run initial migration
**Type:** DB
**Status:** Ready

#### What to implement
With a local PostgreSQL instance running and `DATABASE_URL` set in `apps/api/.env`, run `npx prisma migrate dev --name initial` from the `apps/api` directory. This creates `apps/api/prisma/migrations/YYYYMMDDHHMMSS_initial/migration.sql`. Commit both `schema.prisma` and the migrations folder. Then run `npx prisma generate` to produce the typed Prisma client in `node_modules/@prisma/client`. Ensure `apps/api/package.json` has a `postinstall` script running `prisma generate` so CI environments generate the client after `npm install`.

#### Done when
`npx prisma migrate dev` completes without errors, `npx prisma studio` shows all four tables (`User`, `ServiceItem`, `Proposal`, `ProposalLine`) with all required columns, and `npx prisma generate` produces a typed client with no TypeScript errors.

#### Blocked by
None

---

### INFRA-004-T3 — Create Prisma client singleton in `apps/api/src/db.ts`

**Story:** INFRA-004 — Define Prisma schema and run initial migration
**Type:** Backend
**Status:** Ready

#### What to implement
Create `apps/api/src/db.ts` that exports a single `PrismaClient` instance: `export const db = new PrismaClient()`. In development, attach the instance to `globalThis` to prevent multiple client instances when the process restarts (standard Prisma singleton pattern for hot-reload environments). Import `db` from this module in all route handlers — never instantiate `PrismaClient` directly elsewhere in `apps/api`. Add `db.$disconnect()` in the Fastify `onClose` hook in `apps/api/src/main.ts` to clean up the connection pool on graceful shutdown.

#### Done when
`npx nx build api` compiles without errors, and the Fastify process connects to PostgreSQL on startup (visible in pino logs) and disconnects cleanly when the process receives `SIGTERM`.

#### Blocked by
None

---

## Story: INFRA-005 — Dockerise Fastify API with Chromium for Railway deployment

### INFRA-005-T1 — Write multi-stage Dockerfile for `apps/api`

**Story:** INFRA-005 — Dockerise Fastify API with Chromium for Railway deployment
**Type:** Infra
**Status:** Ready

#### What to implement
Create `apps/api/Dockerfile`. Stage 1 (`builder`): use `node:20-slim` as base, copy the entire monorepo, run `npm ci`, then `npx nx build api` to produce compiled output in `dist/apps/api`. Stage 2 (`runner`): use `node:20-slim` as base, install system dependencies for Chromium (`chromium`, `chromium-sandbox`, `fonts-liberation`, `libatk-bridge2.0-0`, `libgbm1`, `libnss3`, `libxss1`, `ca-certificates` via `apt-get`), copy `dist/apps/api` and production `node_modules` from the builder stage, set `ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium` and `ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true`, expose `PORT`, define `CMD ["node", "main.js"]`. Add a `.dockerignore` at the repo root excluding `node_modules`, `.git`, and `dist`.

#### Done when
`docker build -f apps/api/Dockerfile -t api-test .` completes without errors from the repo root, and a container started with `docker run -e PORT=3001 -e DATABASE_URL=... -e CLERK_SECRET_KEY=... -p 3001:3001 api-test` responds to `GET /health` with HTTP 200.

#### Blocked by
None

---

### INFRA-005-T2 — Verify Puppeteer can launch Chromium inside the container

**Story:** INFRA-005 — Dockerise Fastify API with Chromium for Railway deployment
**Type:** Infra
**Status:** Ready

#### What to implement
Add a temporary `GET /healthz/browser` endpoint in `apps/api/src/plugins/health.ts` that calls `puppeteer.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH, args: ['--no-sandbox', '--disable-setuid-sandbox'] })`, opens a blank page, then closes the browser, and returns `{ "browser": "ok" }`. Install `puppeteer` (which bundles Chromium for local dev) and `puppeteer-core` (for container use) in `apps/api`. Run this endpoint inside the Docker container to confirm Chromium launches without a "Could not find Chromium" error. After verification, keep the browser launch utility in `apps/api/src/lib/browser.ts` (with the correct flags hardcoded) but remove the `/healthz/browser` endpoint.

#### Done when
`curl http://localhost:3001/healthz/browser` from inside the running Docker container returns `{"browser":"ok"}` — confirming Puppeteer can launch Chromium with `--no-sandbox` in the Railway-equivalent Linux environment.

#### Blocked by
None

---

### INFRA-005-T3 — Configure Railway deployment (`railway.toml`)

**Story:** INFRA-005 — Dockerise Fastify API with Chromium for Railway deployment
**Type:** Infra
**Status:** Ready

#### What to implement
Create `apps/api/railway.toml` (Railway config file). Set `[build] dockerfilePath = "apps/api/Dockerfile"` and `[deploy] startCommand = "node dist/apps/api/main.js"`. Set `minInstanceCount = 1` in the deploy section to prevent cold-start latency that would push PDF generation over 5 seconds (per ADR-004). Document `RAILWAY_STATIC_URL` in `apps/api/.env.example` with a comment explaining it is set automatically by Railway and used to construct absolute asset URLs. Commit the `railway.toml` file.

#### Done when
The `railway.toml` file is committed, contains `minInstanceCount = 1`, and the `RAILWAY_STATIC_URL` variable is documented in `apps/api/.env.example`.

#### Blocked by
None

---

## Story: INFRA-006 — Configure Next.js frontend with Clerk session middleware

### INFRA-006-T1 — Install Clerk and configure `clerkMiddleware` in Next.js

**Story:** INFRA-006 — Configure Next.js frontend with Clerk session middleware
**Type:** Frontend
**Status:** Ready

#### What to implement
Install `@clerk/nextjs` in `apps/web`. Create `apps/web/middleware.ts` exporting `clerkMiddleware` from `@clerk/nextjs/server`. Configure the middleware with a route matcher that marks `/` (root/landing), `/sign-in(.*)`, and `/sign-up(.*)` as public routes, and all other routes as protected. The default behaviour of `clerkMiddleware` redirects unauthenticated users to the Clerk-hosted sign-in page — no custom redirect logic needed. Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in `apps/web/.env.local` (from Clerk dashboard) for local development. Wrap the root `apps/web/app/layout.tsx` with `<ClerkProvider>` from `@clerk/nextjs`.

#### Done when
Navigating to `/dashboard` (or any non-public route) in the browser while unauthenticated redirects to the Clerk sign-in URL, and after sign-in the user is redirected back to the originally requested path.

#### Blocked by
None

---

### INFRA-006-T2 — Create protected route group and verify `auth()` helper

**Story:** INFRA-006 — Configure Next.js frontend with Clerk session middleware
**Type:** Frontend
**Status:** Ready

#### What to implement
Create the App Router protected route group directory `apps/web/app/(protected)/` with a minimal `layout.tsx` that calls `auth()` from `@clerk/nextjs/server` and renders `{children}`. Create a placeholder `apps/web/app/(protected)/dashboard/page.tsx` that calls `auth()` as a server component, destructures `userId`, and renders `<p>Logged in as {userId}</p>`. This validates that `auth()` works in a server component on a protected route without TypeScript errors. Ensure `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` are documented in `apps/web/.env.example`.

#### Done when
The `/dashboard` page renders the authenticated Clerk `userId` as a string when accessed with a valid session, and TypeScript compiles the `auth()` call without errors in strict mode.

#### Blocked by
None

---

### INFRA-006-T3 — Implement API client utility that forwards Clerk JWT

**Story:** INFRA-006 — Configure Next.js frontend with Clerk session middleware
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/src/lib/api-client.ts` exporting an `apiFetch(path: string, options?: RequestInit)` async function. Inside, call `auth()` from `@clerk/nextjs/server` to get the session token via `getToken()`, then call `fetch` against `process.env.NEXT_PUBLIC_API_URL + path` with the `Authorization: Bearer <token>` header merged into the provided options. Throw a typed error if the response status is 4xx/5xx, including the status code and response body. This utility will be imported by all server components that call the Fastify API. Export the base URL constant separately so it can be used in client components that manage their own token fetching.

#### Done when
`apiFetch('/health')` called from a Next.js server component returns `{ status: 'ok' }` from the running Fastify API, with no TypeScript errors and the `Authorization` header visible in the Fastify pino request logs.

#### Blocked by
None

---

---

## Story: INFRA-007 — Configure Figma MCP for Claude Code design workflow

### INFRA-007-T1 — Set up Figma MCP server in Claude Code

**Story:** INFRA-007 — Configure Figma MCP for Claude Code design workflow
**Type:** Infra
**Status:** Ready

#### What to implement
Obtain a Figma Personal Access Token: log in to figma.com → profile icon → Settings → Security → Personal access tokens → Generate new token (name it `claude-code`, scope: File content + Dev resources read). In Claude Code, run the `update-config` skill (or edit `.claude/settings.json` directly) to register the Figma remote MCP server:

```json
{
  "mcpServers": {
    "figma": {
      "type": "sse",
      "url": "https://mcp.figma.com/sse",
      "headers": {
        "X-Figma-Token": "<YOUR_PERSONAL_ACCESS_TOKEN>"
      }
    }
  }
}
```

Store the token in `.claude/settings.local.json` (never in the committed `settings.json`). Verify the connection by asking Claude Code to list available Figma tools — the response should include tools like `get_figma_data`, `get_file`, `download_figma_images`.

#### Done when
Claude Code responds to "list Figma MCP tools" with at least 3 Figma tool names, and running `get_figma_data` on a public Figma file URL returns structured JSON without authentication errors. The token must not appear in any committed file.

#### Blocked by
None — developer environment task, no code dependency.

---

## Story: INFRA-008 — App shell: sidebar navigation and dashboard redesign

### INFRA-008-T1 — Build persistent sidebar layout and redesign dashboard

**Story:** INFRA-008 — App shell: sidebar navigation and dashboard redesign
**Type:** Frontend
**Status:** Ready

#### What to implement

**1. `apps/web/src/components/layout/AppSidebar.tsx`** — `'use client'` component:
- Brand row at top: text "AI Bid Assistant" (`text-sm font-bold tracking-wide text-white`)
- Navigation links using Next.js `<Link>` with active state via `usePathname()`:
  - Dashboard → `/dashboard`
  - Rate Card → `/rate-card`
  - Proposals → `/proposals` (links to history page, not yet built — use `/proposals/new` as placeholder until HIST-002-T2 is done)
  - New Proposal → `/proposals/new`
- Clerk `<UserButton />` pinned to the bottom of the sidebar

**2. Update `apps/web/app/(protected)/layout.tsx`** to wrap all protected pages in a 2-column shell:
```tsx
<div className="flex min-h-screen">
  <AppSidebar />
  <main className="flex-1 bg-gray-50">{children}</main>
</div>
```

**3. Redesign `apps/web/app/(protected)/dashboard/page.tsx`** (keep as server component):
- Page heading "Dashboard" + subtitle "Welcome back"
- Two quick-action cards side by side:
  - "New Proposal" (indigo) → `/proposals/new`
  - "Manage Rate Card" (white/outlined) → `/rate-card`
- Remove the raw `userId` and `health.status` debug output

#### Design

**Sidebar** (`w-56 shrink-0 bg-slate-900 text-white flex flex-col sticky top-0 h-screen`):
- Brand: `px-5 py-5 text-sm font-bold tracking-wide`
- Nav section: `flex-1 px-2 py-2 space-y-0.5`
- Nav link default: `flex items-center gap-3 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg transition-colors`
- Nav link active: `bg-slate-800 text-white`
- UserButton row: `px-4 py-4 border-t border-slate-700`

**Dashboard cards** (`grid grid-cols-2 gap-4 mt-6`):
- Indigo card: `rounded-xl bg-indigo-600 p-6 text-white shadow-sm hover:bg-indigo-700 transition-colors`
- Outlined card: `rounded-xl bg-white border border-gray-200 p-6 text-gray-900 shadow-sm hover:bg-gray-50 transition-colors`
- Card title: `text-base font-semibold`, card description: `mt-1 text-sm opacity-75`

#### Done when
Navigating to `/dashboard` shows the sidebar on the left and two quick-action cards. Clicking any nav link highlights it as active and navigates correctly. The sidebar is visible on all protected pages (`/rate-card`, `/proposals/new`). No raw `userId` or API status text appears anywhere.

#### Blocked by
None

---

*Generated by Task Writer Agent.*

---

## Story: INFRA-009 — Configure CORS on the Fastify API

### INFRA-009-T1 — Register `@fastify/cors` plugin with allowed origins

**Story:** INFRA-009 — Configure CORS on the Fastify API
**Type:** Backend
**Status:** Ready

#### What to implement

Install `@fastify/cors` in `apps/api` and register the plugin in `apps/api/src/main.ts` (before any route registration):

```ts
import cors from '@fastify/cors';

await server.register(cors, {
  origin: process.env.CORS_ORIGIN?.split(',') ?? ['http://localhost:3000'],
  credentials: true,
});
```

Add `CORS_ORIGIN` to `apps/api/.env.example` with the value `http://localhost:3000`.
Add `CORS_ORIGIN` to `apps/api/.env` (local dev value, not committed).

For the Railway production environment the variable should be set to the deployed Next.js URL (documented in `apps/api/.env.example`).

#### Done when
- `GET /health` from the browser returns a `Access-Control-Allow-Origin` header matching the request origin when it is in the allowed list.
- A preflight `OPTIONS` request to any API route returns `204` with the correct CORS headers.
- `pnpm nx build api` passes with zero TypeScript errors.

#### Blocked by
None
