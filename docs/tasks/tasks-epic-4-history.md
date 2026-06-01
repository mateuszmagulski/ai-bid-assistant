# Tasks — Proposal History

**Number:** TASKS-004
**Date:** 2026-06-01
**Status:** Draft
**Source Stories:** docs/stories/stories-epic-4-history.md (STORIES-004)
**Total tasks:** 6

> Developer tasks for the History epic: a shared summary DTO, the `GET /proposals` API endpoint with computed totals, and the proposal history UI page with status badges, delete, and duplicate actions.

---

## Story: HIST-001 — Proposal history API endpoint

### HIST-001-T1 — Define `ProposalSummaryDTO` in `@repo/types`

**Story:** HIST-001 — Proposal history API endpoint
**Type:** Shared Types
**Status:** Ready

#### What to implement
In `libs/types/src/proposals.ts`, add and export `ProposalSummaryDTO { id: string; clientName: string; date: string; status: ProposalStatus; total: string; }`. The `total` field is a string to avoid floating-point precision loss when serialising the Prisma `Decimal` aggregate. Re-export `ProposalSummaryDTO` from `libs/types/src/index.ts`. Run `npx nx build types` to confirm compilation. This type is used in the API response schema and in the Next.js frontend fetch call.

#### Done when
`npx nx build types` succeeds and `ProposalSummaryDTO` is importable from `@repo/types` in both `apps/api` and `apps/web` without TypeScript errors.

#### Blocked by
None — decision: five statuses `DRAFT | SENT | ACCEPTED | REJECTED | EXPIRED`. `ProposalSummaryDTO` uses the same `ProposalStatus` union already updated in PROP-001-T1.

---

### HIST-001-T2 — Implement `GET /proposals` route handler with computed totals

**Story:** HIST-001 — Proposal history API endpoint
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/proposals.ts`, register `GET /proposals`. In the handler: call `getOrCreateUser(request.clerkUserId)`. Query the database using a raw Prisma query that fetches all proposals for the user and computes the total per proposal in a single round-trip. Use `db.$queryRaw` or Prisma's `include` with `_sum` to avoid N+1 fetches: `db.proposal.findMany({ where: { userId }, include: { lines: { select: { basePrice: true, overridePrice: true, quantity: true } } }, orderBy: { date: 'desc' } })`. Map the result to `ProposalSummaryDTO[]`: for each proposal, compute `total = lines.reduce((acc, l) => acc + (l.overridePrice ?? l.basePrice).toNumber() * l.quantity, 0)`, then call `.toFixed(2)` and convert to string. Define a Fastify response JSON schema for `ProposalSummaryDTO[]` with `additionalProperties: false` to prevent leaking `userId` or other internal fields.

#### Done when
`GET /proposals` returns HTTP 200 with all the authenticated user's proposals in descending date order, each item includes the correctly computed `total` as a string, an empty array is returned if the user has no proposals, and unauthenticated requests return 401.

#### Blocked by
None

---

### HIST-001-T3 — Write integration tests for `GET /proposals`

**Story:** HIST-001 — Proposal history API endpoint
**Type:** Test
**Status:** Ready

#### What to implement
In `apps/api/src/routes/proposals.test.ts`, add test cases for `GET /proposals`: (1) returns 200 with an empty array for a user with no proposals; (2) returns proposals sorted by date descending (create two proposals with different dates, assert order); (3) the `total` for a proposal with two lines (base prices 100 and 200, quantities 1 and 2) equals `"500.00"` (`100*1 + 200*2`); (4) a line with `overridePrice: 150` contributes `150` (not `basePrice`) to the total; (5) unauthenticated request returns 401; (6) only proposals belonging to the authenticated user are returned — create proposals for two different mock users and assert each GET only returns its own proposals.

#### Done when
All six test cases pass with `npx nx test api` and zero failures.

#### Blocked by
None

---

## Story: HIST-002 — Proposal history UI page

### HIST-002-T1 — Add `listProposals` function to proposals API client

**Story:** HIST-002 — Proposal history UI page
**Type:** Frontend
**Status:** Ready

#### What to implement
In `apps/web/src/lib/proposals-api.ts`, add `listProposals(): Promise<ProposalSummaryDTO[]>` calling `apiFetch('/proposals')` (server-side, via the `apiFetch` utility that forwards the Clerk JWT). Import `ProposalSummaryDTO` from `@repo/types`. The function should throw a typed error if the response is not 200 so the calling server component can handle it with an error boundary. Also ensure `deleteProposal(id: string): Promise<void>` and `duplicateProposal(id: string): Promise<ProposalDTO>` are present in this file (added in PROP-008-T2 and PROP-009-T2 respectively) so the history page can import all three from a single module.

#### Done when
`listProposals()` called from a Next.js server component returns a typed `ProposalSummaryDTO[]` array populated with the user's real proposals from the Fastify API, with no TypeScript errors.

#### Blocked by
None

---

### HIST-002-T2 — Build proposal history server component at `/proposals`

**Story:** HIST-002 — Proposal history UI page
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/app/(protected)/proposals/page.tsx` as a React Server Component. Call `listProposals()` server-side to fetch data without a loading flash. Pass the result to a `<ProposalHistoryTable>` client component (built in T3). If the array is empty, render a clear empty-state: `<p>No proposals yet — create your first one.</p>` with a link to `/proposals/new`. Add a "New proposal" button linking to `/proposals/new`. The page is protected by the `(protected)` route group's `clerkMiddleware` — no additional auth check needed at the page level.

#### Done when
Navigating to `/proposals` while authenticated renders the history list server-side (content present in the HTML source without a client-side fetch), shows the empty-state message when the user has no proposals, and shows the table when proposals exist.

#### Blocked by
None

---

### HIST-002-T3 — Build `ProposalHistoryTable` client component

**Story:** HIST-002 — Proposal history UI page
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/src/components/proposals/ProposalHistoryTable.tsx` as a `'use client'` component accepting `initialProposals: ProposalSummaryDTO[]`. Render a table with columns: Client Name, Date (formatted with `Intl.DateTimeFormat` e.g. `{ dateStyle: 'medium' }`), Total (formatted with `Intl.NumberFormat` using currency from the proposal — default to `'PLN'` for MVP), Status (rendered as a coloured badge: Draft = grey, Sent = blue, Accepted = green, Rejected = red, Expired = orange), and Actions. Each row Actions column contains: a link "Edit" to `/proposals/:id/edit`, a "Duplicate" button (calls `duplicateProposal(id)` then `router.push` to the new proposal's edit page), and a "Delete" button (calls `deleteProposal(id)` after `window.confirm`, then removes the row from local state). Show a loading spinner on the Duplicate button while the request is in progress. Display any API errors inline in the affected row.

#### Done when
The table renders all required columns; the status badge shows the correct colour per status; clicking "Duplicate" navigates to the new proposal's edit page; clicking "Delete" shows a confirmation, then removes the row from the table without a page reload; date and total are formatted in a human-readable way.

#### Blocked by
None — decision: five statuses with badge colours: Draft = grey, Sent = blue, Accepted = green, Rejected = red, Expired = orange.

---

*Generated by Task Writer Agent.*
