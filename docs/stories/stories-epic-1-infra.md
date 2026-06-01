# Stories — Infrastructure & Project Setup

**Number:** STORIES-001
**Date:** 2026-06-01
**Status:** Draft
**Source PDRs:** PDR-001 — AI Bid Assistant MVP
**ADRs consulted:** ADR-001 (Nx Monorepo), ADR-002 (Fastify REST API), ADR-003 (Clerk Auth), ADR-004 (Puppeteer PDF), ADR-005 (Snapshot Rate Card)
**Total stories:** 6

> These stories cover all foundational infrastructure work required before any product feature can be built. They establish the Nx monorepo scaffold, shared types library, Fastify service bootstrap with Clerk JWT middleware, Prisma schema and initial migration, and the Railway Docker image with Chromium baked in. No product functionality is delivered in this epic — all stories are prerequisites for the Proposals, Rate Card, and History epics.

---

## Epic: Infrastructure

### INFRA-001 — Scaffold Nx monorepo with web and api apps

**As a** developer, **I want to** have a working Nx monorepo containing `apps/web` (Next.js 14) and `apps/api` (Fastify, Node.js) with a shared `libs/types` package, **so that** both applications can be developed, built, and tested independently from a single repository without manual workspace wiring.

#### Acceptance Criteria
- [x] Running `npx nx build web` from the repo root produces a successful Next.js build with no errors.
- [x] Running `npx nx build api` from the repo root produces a successful Node.js/Fastify build with no errors.
- [x] `libs/types` is importable in both `apps/web` and `apps/api` as `@repo/types` without a publish step.
- [x] Running `npx nx affected --target=build` after changing only `apps/web` does not trigger a rebuild of `apps/api`.
- [x] `nx.json` and all project configuration files are committed to the repository.
- [x] `.env.example` files are present in both `apps/web` and `apps/api` documenting all required environment variables.

#### Technical Notes
- Per ADR-001 (Nx), use `@nx/next` plugin for `apps/web` and `@nx/node` plugin for `apps/api`. Do not use Turborepo or plain npm workspaces.
- `libs/types` must contain only TypeScript type definitions and DTOs — no runtime code shared between `web` and `api` per the architecture constraint.
- Nx task cache is local only for MVP; Nx Cloud remote caching is not required.
- Folder conventions must match architecture document: `apps/web`, `apps/api`, `libs/types`.
- Use TypeScript in strict mode across all packages.

#### Blockers
- None

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP
- ADRs: ADR-001 — Monorepo Tooling (Nx), ADR-002 — Dedicated Fastify REST API

---

### INFRA-002 — Bootstrap Fastify API service with health endpoint

**As a** developer, **I want to** have a running Fastify application in `apps/api` with a `/health` endpoint and structured JSON logging, **so that** Railway can verify the service is alive and all subsequent API routes have a consistent foundation to build on.

#### Acceptance Criteria
- [x] `GET /health` returns HTTP 200 with body `{ "status": "ok" }`.
- [x] All requests are logged in JSON format with at minimum: timestamp, method, URL, status code, and response time.
- [x] The server starts on the port defined by the `PORT` environment variable, falling back to `3001`.
- [x] ajv is configured as Fastify's schema validator; an endpoint registered with a JSON schema that receives a malformed payload returns HTTP 400 with a descriptive validation error message.
- [x] The application exits with a non-zero code if a required environment variable is missing at startup.

#### Technical Notes
- Per ADR-002 (Fastify), use Fastify's built-in `pino` logger for structured JSON logging — do not add a separate logging library.
- ajv schema validation is Fastify's default; ensure `ajv` options are configured for strict mode to surface schema errors early.
- Use Fastify plugins (`fastify.register`) for route grouping from the start to keep the plugin architecture coherent as more routes are added.
- The Railway Dockerfile will be addressed in INFRA-005; for this story the service only needs to run locally via `npx nx serve api`.

#### Blockers
- None

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP
- ADRs: ADR-002 — Dedicated Fastify REST API

---

### INFRA-003 — Integrate Clerk JWT middleware into Fastify

**As a** developer, **I want to** have a Fastify plugin that validates Clerk JWTs on every protected route and rejects unauthenticated requests with HTTP 401, **so that** all product API endpoints are secured from the first commit and no custom validation logic needs to be written per route.

#### Acceptance Criteria
- [x] A request to any protected route without an `Authorization: Bearer <token>` header returns HTTP 401.
- [x] A request with an invalid or expired Clerk JWT returns HTTP 401.
- [x] A request with a valid Clerk JWT reaches the route handler and has the Clerk `userId` available in the request context.
- [x] The `/health` endpoint is explicitly excluded from JWT validation and remains publicly accessible.
- [x] Unauthenticated request to the API endpoint returns 401.

#### Technical Notes
- Per ADR-003 (Clerk), use `@clerk/backend` `verifyToken()` inside a Fastify `onRequest` hook — no custom JWT parsing or validation logic.
- The Clerk secret key and publishable key must be read from environment variables (`CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`); never hardcoded.
- The Fastify plugin should decorate the request object with the verified `clerkUserId` so route handlers can access it without re-parsing the token.
- Next.js frontend authentication (clerkMiddleware, `auth()` server component helper) is configured separately in `apps/web` and is not part of this story.

#### Blockers
- None

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Security constraint)
- ADRs: ADR-003 — Authentication Strategy (Clerk), ADR-002 — Dedicated Fastify REST API

---

### INFRA-004 — Define Prisma schema and run initial migration

**As a** developer, **I want to** have a Prisma schema defining all MVP entities (`User`, `ServiceItem`, `Proposal`, `ProposalLine`) with the correct relationships and constraints, and an applied initial migration on the Railway PostgreSQL instance, **so that** all product stories can persist and query data immediately.

#### Acceptance Criteria
- [ ] `npx prisma migrate dev` runs without errors on a local PostgreSQL instance and produces an `initial` migration.
- [ ] The `User` table has a `clerkId` column with a unique constraint.
- [ ] The `ServiceItem` table has `id`, `name`, `description`, `basePrice` (Decimal), `currency` (default "PLN"), `active` (default true), `createdAt`, `updatedAt` columns.
- [ ] The `Proposal` table has a `status` column constrained to the enum values `DRAFT`, `SENT`, `ACCEPTED`, `REJECTED`.
- [ ] The `ProposalLine` table has `basePrice` (Decimal, required), `overridePrice` (Decimal, nullable), `quantity` (Int, default 1), `name` (String, copied at creation), and a nullable `serviceItemId`.
- [ ] `npx prisma generate` produces a typed Prisma client with no TypeScript errors.
- [ ] The `DATABASE_URL` environment variable is the sole connection configuration; it is documented in `apps/api/.env.example`.

#### Technical Notes
- Per ADR-005 (Snapshot Semantics), `ProposalLine.basePrice` and `ProposalLine.name` are plain columns — not foreign-key lookups into `ServiceItem`. The `serviceItemId` is nullable (soft FK) to handle future service deletion without breaking proposal history.
- Per ADR-005, total proposal price is computed at query time (`SUM(COALESCE(overridePrice, basePrice) * quantity)`); it must NOT be stored as a column on `Proposal`.
- Per ADR-003, the `User.clerkId` is the link between Clerk identity and application data; it must have a `@unique` constraint.
- Prisma client should be instantiated as a singleton in `apps/api/src/db.ts` to avoid connection pool exhaustion.
- Currency support: the schema uses `String` for `currency` per architecture document. See BLOCKER below.

#### Blockers
- PDR-001 Open Question 2: Which currencies must be supported (PLN only, or also EUR/GBP)? This affects whether `currency` should be a Prisma enum or a free-form string. The current schema uses `String @default("PLN")` as a safe default; the migration may need to be updated once this question is answered.

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP
- ADRs: ADR-005 — Rate Card Data Model (Snapshot Semantics), ADR-003 — Authentication Strategy (Clerk), ADR-002 — Dedicated Fastify REST API

---

### INFRA-005 — Dockerise Fastify API with Chromium for Railway deployment

**As a** developer, **I want to** have a Dockerfile for `apps/api` that installs a compatible Chromium binary alongside the Node.js application, **so that** Puppeteer can generate PDFs on Railway without cold-start browser-initialization failures.

#### Acceptance Criteria
- [ ] `docker build` of `apps/api` completes without errors on the CI host.
- [ ] A container started from the built image responds to `GET /health` with HTTP 200.
- [ ] Puppeteer can launch a headless Chromium browser inside the container without throwing a "Could not find Chromium" error.
- [ ] The Docker image is deployable to Railway via the project's Railway configuration.
- [ ] The `RAILWAY_STATIC_URL` or equivalent environment variable is documented in `apps/api/.env.example`.

#### Technical Notes
- Per ADR-004 (Puppeteer), Chromium must be baked into the Docker image at build time — it must not be downloaded at runtime per request. Use `puppeteer-core` with a system-installed Chromium or `puppeteer` (which bundles Chromium) depending on image size tolerance (~200–300 MB overhead noted in ADR-004).
- ADR-004 notes that cold starts on Railway (container scaling from zero) include browser initialization time (~500 ms–1 s), which narrows the margin against the 5-second PDF acceptance criterion. Set a minimum instance count of 1 in Railway production configuration to mitigate this.
- Pass `--no-sandbox` and `--disable-setuid-sandbox` Chromium flags when running inside a container (standard Linux container requirement).
- The Dockerfile should use a multi-stage build: a `builder` stage runs `npx nx build api`, and a `runner` stage copies the compiled output and installs only production dependencies to reduce final image size.

#### Blockers
- None

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (PDF export, deployment)
- ADRs: ADR-004 — PDF Generation (Puppeteer), ADR-002 — Dedicated Fastify REST API

---

### INFRA-006 — Configure Next.js frontend with Clerk session middleware

**As a** developer, **I want to** have `apps/web` configured with `clerkMiddleware` protecting all non-public App Router routes and redirecting unauthenticated users to the Clerk sign-in page, **so that** every product page is protected from the first feature story onward without per-page auth boilerplate.

#### Acceptance Criteria
- [ ] Navigating to any protected route (e.g., `/dashboard`) while unauthenticated redirects the browser to the Clerk-hosted sign-in page.
- [ ] After a successful Clerk sign-in, the user is redirected back to the originally requested URL.
- [ ] The `/` (landing/sign-in) route is publicly accessible without a Clerk session.
- [ ] `auth()` from `@clerk/nextjs/server` is callable inside a server component on a protected page without TypeScript errors.
- [ ] Clerk environment variables (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`) are documented in `apps/web/.env.example`.

#### Technical Notes
- Per ADR-003 (Clerk), use `clerkMiddleware` in `apps/web/middleware.ts` for App Router route protection. Do not implement custom session validation.
- Use `@clerk/nextjs` package for the Next.js frontend; use `@clerk/backend` only in `apps/api`.
- The `clerkMiddleware` should use a route matcher to explicitly mark public routes (sign-in, sign-up) so all other routes require a valid session by default.
- Per the architecture document, the Next.js frontend forwards the Clerk JWT to the Fastify API in the `Authorization: Bearer` header on every server-side API call.

#### Blockers
- None

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Security constraint)
- ADRs: ADR-003 — Authentication Strategy (Clerk), ADR-001 — Monorepo Tooling (Nx)

---

*Generated by Story Writer Agent.*
