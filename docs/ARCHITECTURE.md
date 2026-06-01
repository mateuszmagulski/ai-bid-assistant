# Architecture — AI Bid Assistant

**Version:** 1.0
**Date:** 2026-06-01
**Status:** Proposed (aligned with ADR-001 through ADR-005)

---

## 1. Overview

AI Bid Assistant is a web application for generating, managing, and exporting client proposals. The MVP targets a single user and is designed to accommodate 2–3 team members within six months without a structural refactor.

The system consists of two independently deployed services sharing TypeScript types via an Nx monorepo:

- **`apps/web`** — Next.js 14 frontend, deployed on Vercel
- **`apps/api`** — Fastify REST API, deployed on Railway

---

## 2. System Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                          Browser                                 │
│                     Next.js 14 (Vercel)                         │
│                                                                  │
│  App Router · Clerk session middleware · React UI components    │
└──────────────────────────┬──────────────────────────────────────┘
                           │ HTTP (REST) + Clerk JWT
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                  Fastify API Service (Railway)                   │
│                                                                  │
│  Route handlers · ajv schema validation · Clerk JWT middleware  │
│  Business logic · Puppeteer PDF generation                      │
└──────────────────────────┬──────────────────────────────────────┘
                           │ Prisma ORM
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                  PostgreSQL (Railway)                            │
└─────────────────────────────────────────────────────────────────┘

                           ┌──────────────────────────────────────┐
                           │  Clerk (hosted)                      │
                           │  Identity · JWTs · User management   │
                           └──────────────────────────────────────┘
```

---

## 3. Monorepo Structure

Managed with **Nx** ([ADR-001](adr/ADR-001.md)).

```
/
├── apps/
│   ├── web/          # Next.js 14 frontend
│   └── api/          # Fastify REST API
├── libs/
│   └── types/        # Shared TypeScript types and DTOs (@repo/types)
├── docs/
│   ├── adr/          # Architecture Decision Records
│   └── templates/
├── nx.json
└── package.json
```

`libs/types` is the only shared package in the MVP. Both `apps/web` and `apps/api` consume it without a publish step. Nx task caching ensures unchanged packages are not rebuilt on every CI run.

---

## 4. Tech Stack

| Layer | Choice | Decision |
|---|---|---|
| Frontend framework | Next.js 14 (App Router) | — |
| Backend framework | Fastify | [ADR-002](adr/ADR-002.md) |
| Monorepo tooling | Nx | [ADR-001](adr/ADR-001.md) |
| Authentication | Clerk | [ADR-003](adr/ADR-003.md) |
| Database | PostgreSQL (Railway) | — |
| ORM | Prisma | — |
| PDF generation | Puppeteer (headless Chromium) | [ADR-004](adr/ADR-004.md) |
| Frontend deployment | Vercel | — |
| API deployment | Railway | — |
| Language | TypeScript (strict) | — |

---

## 5. Authentication Flow

Handled by **Clerk** ([ADR-003](adr/ADR-003.md)).

```
Browser                    Next.js (web)              Fastify (api)
  │                              │                          │
  │── sign-in (Clerk UI) ───────▶│                          │
  │◀── Clerk session cookie ─────│                          │
  │                              │                          │
  │── request page ─────────────▶│                          │
  │                         clerkMiddleware                  │
  │                         verifies session                 │
  │                              │── API call + JWT ────────▶│
  │                              │                  @clerk/backend
  │                              │                  verifyToken()
  │                              │◀── response ─────────────│
  │◀── rendered page ────────────│                          │
```

- `clerkMiddleware` in Next.js protects App Router routes.
- The Fastify API validates Clerk JWTs on every protected endpoint using `@clerk/backend`.
- The `User` table in PostgreSQL stores a `clerkId` to link Clerk identities to application data.

---

## 6. Data Model

Core entities and their relationships. Full rationale in [ADR-005](adr/ADR-005.md).

```
User
  id          String   @id
  clerkId     String   @unique
  proposals   Proposal[]
  serviceItems ServiceItem[]

ServiceItem (rate card)
  id          String   @id
  name        String
  description String?
  basePrice   Decimal
  currency    String   @default("PLN")
  active      Boolean  @default(true)

Proposal
  id          String   @id
  userId      String
  clientName  String
  date        DateTime
  description String?
  status      Enum     (DRAFT | SENT | ACCEPTED | REJECTED)
  lines       ProposalLine[]

ProposalLine
  id              String   @id
  proposalId      String
  serviceItemId   String?  (nullable soft FK — snapshot semantics)
  name            String   (copied from ServiceItem at creation)
  basePrice       Decimal  (copied from ServiceItem at creation)
  overridePrice   Decimal? (optional per-line discount)
  quantity        Int
  -- effectivePrice = overridePrice ?? basePrice
```

**Key invariant:** `ProposalLine.basePrice` is a snapshot copied from `ServiceItem.basePrice` at the moment the line is added. Subsequent changes to the rate card do not affect existing proposals. See [ADR-005](adr/ADR-005.md).

---

## 7. PDF Generation

Handled by **Puppeteer** ([ADR-004](adr/ADR-004.md)) inside the Fastify API service.

```
POST /proposals/:id/export
  │
  ├── Fetch proposal + lines from PostgreSQL
  ├── Render HTML/CSS template (same template as browser preview)
  ├── Launch Puppeteer (headless Chromium)
  ├── page.pdf() → Buffer
  └── Return PDF as application/pdf response
```

- Target generation time: **< 5 seconds** per acceptance criterion.
- The HTML/CSS template is shared between the browser live-preview and PDF export — a single source of truth for document appearance.
- Railway deployment keeps Chromium in a persistent container, avoiding serverless cold-start limits.

---

## 8. Deployment

| Service | Platform | Notes |
|---|---|---|
| `apps/web` | Vercel | Automatic deploy on push to `main` |
| `apps/api` | Railway | Node.js container; Chromium baked into Docker image |
| PostgreSQL | Railway | Managed PostgreSQL instance |
| Clerk | Clerk cloud | Hosted identity service |

---

## 9. Key Constraints

- **Single-user MVP.** Auth scaffolding (Clerk organisations) is in place for multi-user expansion without a data model refactor.
- **Historical proposal accuracy.** Rate card changes must never alter prices on existing proposals — enforced by the snapshot data model.
- **No serverless PDF generation.** Puppeteer requires a persistent Node.js process; the Fastify service on Railway satisfies this.
- **Shared types only via `@repo/types`.** No shared runtime code between `web` and `api` beyond type definitions.

---

## 10. ADR Index

| # | Title | Status |
|---|---|---|
| [ADR-001](adr/ADR-001.md) | Monorepo Tooling — Nx | Proposed |
| [ADR-002](adr/ADR-002.md) | Dedicated Fastify REST API as Backend Service | Proposed |
| [ADR-003](adr/ADR-003.md) | Authentication Strategy — Clerk | Proposed |
| [ADR-004](adr/ADR-004.md) | PDF Generation — Puppeteer (Headless Chromium) | Proposed |
| [ADR-005](adr/ADR-005.md) | Rate Card Data Model — Snapshot Semantics on Proposal Lines | Proposed |
