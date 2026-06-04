# Backlog — AI Bid Assistant

**Total tasks:** 66
**Updated:** 2026-06-04

Feature-by-feature order — each feature is complete (backend + frontend + tests) before moving on.
Docker and Railway come last, when there is something real to containerise.
No task requires anything that appears later in the list.

---

## Phase 1 — Project Scaffold

| #   | ID           | Description                                                    | Type         | Status |
| --- | ------------ | -------------------------------------------------------------- | ------------ | ------ |
| 1   | INFRA-001-T1 | Initialise Nx workspace with `web` and `api` apps              | Infra        | Done   |
| 2   | INFRA-001-T2 | Create shared `libs/types` package importable as `@repo/types` | Shared Types | Done   |
| 3   | INFRA-001-T3 | Add `.env.example` files for `apps/api` and `apps/web`         | Infra        | Done   |
| 4   | INFRA-001-T4 | Write root `README.md`                                         | Docs         | Done   |

---

## Phase 2 — API Foundation (Fastify + Prisma + Clerk backend)

| #   | ID           | Description                                                              | Type    | Status |
| --- | ------------ | ------------------------------------------------------------------------ | ------- | ------ |
| 4   | INFRA-002-T1 | Fastify server entrypoint with pino logging and `GET /health`            | Backend | Done   |
| 5   | INFRA-002-T2 | Configure ajv strict schema validation on Fastify                        | Backend | Done   |
| 6   | INFRA-003-T1 | Clerk JWT verification Fastify plugin (`onRequest` hook)                 | Backend | Done   |
| 7   | INFRA-003-T2 | Exclude `/health` from JWT check + TypeScript `clerkUserId` augmentation | Backend | Done   |
| 8   | INFRA-004-T1 | Define Prisma schema (User, ServiceItem, Proposal, ProposalLine)         | DB      | Done   |
| 9   | INFRA-004-T2 | Run initial Prisma migration and generate client                         | DB      | Done   |
| 10  | INFRA-004-T3 | Prisma client singleton in `apps/api/src/db.ts`                          | Backend | Done   |
| 10a | INFRA-009-T1 | Configure `@fastify/cors` with `CORS_ORIGIN` env var                     | Backend | Done   |

---

## Phase 3 — Frontend Foundation (Next.js + Clerk)

| #   | ID           | Description                                                             | Type     |
| --- | ------------ | ----------------------------------------------------------------------- | -------- | ---- |
| 11  | INFRA-006-T1 | Install `@clerk/nextjs`, configure `clerkMiddleware` in `middleware.ts` | Frontend | Done |
| 12  | INFRA-006-T2 | Create `(protected)` route group, verify `auth()` in a server component | Frontend | Done |
| 13  | INFRA-006-T3 | `apiFetch` utility that forwards Clerk JWT to the Fastify API           | Frontend | Done |

---

## Phase 4 — Rate Card (full feature)

| #   | ID          | Description                                                                              | Type         | Status |
| --- | ----------- | ---------------------------------------------------------------------------------------- | ------------ | ------ |
| 14  | RATE-001-T1 | Define `ServiceItemDTO`, `CreateServiceItemDTO`, `UpdateServiceItemDTO` in `@repo/types` | Shared Types | Done   |
| 15  | RATE-001-T3 | `getOrCreateUser(clerkId)` helper — upsert User via Prisma                               | Backend      | Done   |
| 16  | RATE-001-T2 | `GET /rate-card` — list service items for the authenticated user                         | Backend      | Done   |
| 17  | RATE-002-T1 | `POST /rate-card` — create a new service item                                            | Backend      | Done   |
| 18  | RATE-003-T1 | `PATCH /rate-card/:id` — edit a service item with ownership check                        | Backend      | Done   |
| 19  | RATE-004-T1 | `DELETE /rate-card/:id` — soft delete (`active: false`)                                  | Backend      | Done   |
| 20  | RATE-005-T1 | Typed API client for rate card in `apps/web/src/lib/rate-card-api.ts`                    | Frontend     | Done   |
| 21  | RATE-005-T2 | `/rate-card` page — server component that fetches and renders the list                   | Frontend     | Done   |
| 22  | RATE-005-T3 | `RateCardTable` — inline edit and deactivate action per row                              | Frontend     | Done   |
| 23  | RATE-005-T4 | `AddServiceForm` — form for creating a new service item                                  | Frontend     | Done   |
| 24  | RATE-005-T5 | Integration tests for all rate card API routes                                           | Test         | Done   |
| 25  | RATE-004-T2 | Snapshot invariant test — editing rate card must not change `ProposalLine.basePrice`     | Test         | Done   |

---

## Phase 5 — Create and Edit Proposal Header

| #   | ID          | Description                                                                                       | Type         | Status |
| --- | ----------- | ------------------------------------------------------------------------------------------------- | ------------ | ------ |
| 26  | PROP-001-T1 | Define `ProposalDTO`, `CreateProposalDTO`, `UpdateProposalDTO`, `ProposalStatus` in `@repo/types` | Shared Types | Done   |
| 27  | PROP-001-T2 | `POST /proposals` — create a proposal with status `DRAFT`                                         | Backend      | Done   |
| 28  | PROP-002-T1 | `GET /proposals/:id` and `PATCH /proposals/:id` — read and edit proposal header                   | Backend      | Done   |
| 29  | PROP-001-T3 | `/proposals/new` page — new proposal form                                                         | Frontend     | Done   |
| 29a | INFRA-008-T1 | App shell: sidebar navigation + dashboard redesign                                               | Frontend     | Done   |
| 30  | PROP-002-T2 | `/proposals/[id]/edit` page with `ProposalEditForm` (header fields)                               | Frontend     | Done   |
| 30a | PROP-002-T3 | `PATCH /proposals/:id/status` — dedicated status change endpoint (allows revert to DRAFT)         | Backend      | Done   |

---

## Phase 6 — Proposal Line Items

| #   | ID          | Description                                                                   | Type         | Status |
| --- | ----------- | ----------------------------------------------------------------------------- | ------------ | ------ |
| 31  | PROP-003-T1 | Define `ProposalLineDTO`, `AddLineDTO`, `UpdateLineDTO` in `@repo/types`      | Shared Types | Done   |
| 32  | PROP-003-T2 | `POST /proposals/:id/lines` — snapshot copy from rate card (ADR-005)          | Backend      | Done   |
| 33  | PROP-004-T1 | `PATCH /proposals/:proposalId/lines/:lineId` — set or clear override price    | Backend      | Done   |
| 34  | PROP-005-T1 | `DELETE /proposals/:proposalId/lines/:lineId` — remove a line item            | Backend      | Done   |
| 35  | PROP-003-T3 | `AddLineForm` — active service item selector from the rate card               | Frontend     | Done   |
| 36  | PROP-004-T2 | Effective price (`overridePrice ?? basePrice`) and grand total in the UI      | Frontend     | Done   |
| 37  | PROP-005-T2 | `ProposalLinesTable` — line list with inline override input and remove button | Frontend     | Done   |
| 38  | PROP-ALL-T2 | Integration tests for line item management + snapshot invariant               | Test         | Done   |

---

## Phase 7 — Live Proposal Preview

| #   | ID          | Description                                                                                   | Type     | Status |
| --- | ----------- | --------------------------------------------------------------------------------------------- | -------- | ------ |
| 39  | PROP-006-T1 | `GET /proposals/:id/full` — proposal with lines and computed `total`                          | Backend  | Done   |
| 40  | PROP-006-T2 | `ProposalTemplate` — portable HTML/CSS component (single source of truth for preview and PDF) | Frontend | Done   |
| 41  | PROP-006-T3 | `/proposals/[id]/preview` page rendering `ProposalTemplate`                                   | Frontend | Done   |

---

## Phase 8 — PDF Export

| #   | ID          | Description                                                                | Type     |
| --- | ----------- | -------------------------------------------------------------------------- | -------- |
| 42  | PROP-007-T1 | Puppeteer browser pool singleton in `apps/api/src/lib/browser.ts`          | Backend  | Done   |
| 43  | PROP-007-T2 | `POST /proposals/:id/export` — PDF generation via Puppeteer (target < 5 s) | Backend  | Done   |
| 44  | PROP-007-T3 | `ExportPdfButton` — file download with progress spinner                    | Frontend | Done   |
| 45  | PROP-007-T4 | Integration test for PDF export (real Chromium, 15 s timeout)              | Test     |

---

## Phase 9 — Proposal History

| #   | ID          | Description                                                                        | Type         | Status |
| --- | ----------- | ---------------------------------------------------------------------------------- | ------------ | ------ |
| 46  | HIST-001-T1 | Define `ProposalSummaryDTO` (id, clientName, date, status, total) in `@repo/types` | Shared Types | Done   |
| 47  | HIST-001-T2 | `GET /proposals` — list with computed totals, sorted by date descending            | Backend      | Done   |
| 48  | HIST-002-T1 | `listProposals()` in `proposals-api.ts` (+ delete and duplicate stubs)             | Frontend     | Done   |
| 49  | HIST-002-T2 | `/proposals` page — server component with history list and empty state             | Frontend     | Done   |
| 50  | HIST-002-T3 | `ProposalHistoryTable` — columns, status colour badges, action placeholders        | Frontend     | Done   |
| 51  | HIST-001-T3 | Integration tests for `GET /proposals` (ordering, total, user isolation)           | Test         | Done   |

---

## Phase 10 — Delete Proposal

| #   | ID          | Description                                                                            | Type     | Status |
| --- | ----------- | -------------------------------------------------------------------------------------- | -------- | ------ |
| 52  | PROP-008-T1 | `DELETE /proposals/:id` — cascade delete with lines (Prisma `onDelete: Cascade`)       | Backend  | Done   |
| 53  | PROP-008-T2 | "Delete proposal" button on edit page with `window.confirm` → redirect to `/proposals` | Frontend | Done   |

---

## Phase 11 — Duplicate Proposal

| #   | ID          | Description                                                                             | Type     | Status |
| --- | ----------- | --------------------------------------------------------------------------------------- | -------- | ------ |
| 54  | PROP-009-T1 | `POST /proposals/:id/duplicate` — full copy in a Prisma `$transaction`, status `DRAFT`  | Backend  | Done   |
| 55  | PROP-009-T2 | "Duplicate" button in `ProposalHistoryTable` → redirect to the new proposal's edit page | Frontend | Done   |

---

## Phase 12 — Remaining Tests

| #   | ID          | Description                                                                        | Type | Status |
| --- | ----------- | ---------------------------------------------------------------------------------- | ---- | ------ |
| 56  | PROP-ALL-T1 | Integration tests for proposal CRUD — POST, GET, PATCH, DELETE + 401/403/404 cases | Test | Done   |

---

## Phase 13 — Docker and Railway (deployment)

| #   | ID           | Description                                                                       | Type  |
| --- | ------------ | --------------------------------------------------------------------------------- | ----- |
| 57  | INFRA-005-T1 | Multi-stage Dockerfile for `apps/api` with Chromium                               | Infra |
| 58  | INFRA-005-T2 | Verify Puppeteer can launch Chromium inside the Docker container                  | Infra |
| 59  | INFRA-005-T3 | `railway.toml` with `minInstanceCount = 1` and environment variable documentation | Infra |

---

## Bug Fixes

| #  | ID         | Description                                                                              | Type     | Status |
| -- | ---------- | ---------------------------------------------------------------------------------------- | -------- | ------ |
| 60 | BUG-001-T1 | Fix "Proposals" sidebar nav link href from `/proposals/new` → `/proposals` in AppSidebar | Frontend | Done   |
| 61 | BUG-002-T1 | DELETE proposal line sends `Content-Type: application/json` with empty body — Fastify rejects with "Body cannot be empty" | Frontend |        |

---

## Resolved decisions (session-001, 2026-06-01)

All open questions from PDR-001 answered. Tasks below should use the final implementation, not the interim.

| Task              | Decision                                                                     |
| ----------------- | ---------------------------------------------------------------------------- |
| INFRA-004-T1 (#8) | `currency` field kept as `String @default("PLN")` — not exposed in UI        |
| RATE-002-T1 (#17) | No `currency` field in the API request body; hardcoded `"PLN"` internally    |
| RATE-005-T4 (#23) | No currency input in the form                                                |
| PROP-001-T1 (#26) | `ProposalStatus` enum: `DRAFT \| SENT \| ACCEPTED \| REJECTED \| EXPIRED`    |
| PROP-006-T2 (#40) | Logo via `<img src="/logo.png">` — static file at `apps/web/public/logo.png` |
| PROP-007-T2 (#43) | Same — Puppeteer loads `/logo.png` from the Next.js public directory         |
| HIST-001-T1 (#46) | `ProposalSummaryDTO` includes all 5 statuses                                 |
| HIST-002-T3 (#50) | 5 badge colours (one per status)                                             |
