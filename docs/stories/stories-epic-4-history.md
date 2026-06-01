# Stories — Proposal History

**Number:** STORIES-004
**Date:** 2026-06-01
**Status:** Draft
**Source PDRs:** PDR-001 — AI Bid Assistant MVP
**ADRs consulted:** ADR-002 (Fastify REST API), ADR-003 (Clerk Auth), ADR-005 (Snapshot Rate Card)
**Total stories:** 2

> These stories implement the History epic from PDR-001: a read-only list of all proposals showing client name, date, total value, and status. This gives the user a quick overview without opening each proposal. Stories depend on the Proposals epic (PROP-001 through PROP-005) being complete, as proposals must exist before a history list is meaningful.

---

## Epic: History

### HIST-001 — Proposal history API endpoint

**As a** user, **I want to** retrieve a list of all my proposals with their client name, date, computed total value, and status via the API, **so that** the frontend can render a history view without multiple round-trips to fetch individual proposals.

#### Acceptance Criteria
- [ ] `GET /proposals` returns HTTP 200 with a JSON array of all `Proposal` records belonging to the authenticated user.
- [ ] Unauthenticated request to `GET /proposals` returns 401.
- [ ] Each item in the response includes: `id`, `clientName`, `date`, `status`, and `total` (the computed sum of all line effective prices).
- [ ] `total` equals `SUM(COALESCE(overridePrice, basePrice) * quantity)` across all `ProposalLine` records for that proposal; it is computed at query time, not stored.
- [ ] If the user has no proposals, the endpoint returns HTTP 200 with an empty array.
- [ ] Proposals are returned in descending order of `date` (most recent first).
- [ ] Request with a malformed payload (if any query parameters are accepted) returns 400 with a descriptive validation error message.

#### Technical Notes
- Per ADR-005 (Snapshot Semantics), `total` is never stored on the `Proposal` table — it must be computed by the Prisma query using an aggregate on `ProposalLine`. Use Prisma's `_sum` aggregate or a raw SQL `SUM` in the same query to avoid N+1 fetches.
- Per ADR-002 (Fastify), define a JSON response schema for `GET /proposals` so Fastify serialises only the allowed fields. Do not leak internal fields (e.g., `userId`).
- Per ADR-003 (Clerk), the query must be scoped to `WHERE proposal.userId = <internal user id>` derived from the verified Clerk JWT — never return proposals from other users.
- The `@repo/types` package must export a `ProposalSummaryDTO` type (with `total` as a string to avoid floating-point issues) used by both the API response schema and the Next.js frontend.

#### Blockers
- PDR-001 Open Question 3: What proposal statuses are required? The current enum (`DRAFT | SENT | ACCEPTED | REJECTED`) is defined in the Prisma schema (INFRA-004) and is used as-is for this endpoint. If the stakeholder requires additional statuses, the Prisma enum and this endpoint's response schema will need updating.

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (History epic)
- ADRs: ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk), ADR-005 — Rate Card Data Model (Snapshot Semantics)

---

### HIST-002 — Proposal history UI page

**As a** user, **I want to** see a list of all my proposals on a dedicated history page showing client name, date, total value, and status, **so that** I have a quick overview of all engagements without having to open each proposal individually.

#### Acceptance Criteria
- [ ] The `/proposals` page is accessible only to authenticated users; unauthenticated access redirects to the Clerk sign-in page.
- [ ] The page displays a table or list of all proposals with columns: client name, date (formatted as a human-readable date), total value (formatted as a currency amount), and status.
- [ ] Proposals are displayed in descending date order (most recent first), matching the order returned by the API.
- [ ] If the user has no proposals, a clear empty-state message is shown (e.g., "No proposals yet — create your first one").
- [ ] Each row includes a link or button to open the full proposal detail/edit page.
- [ ] Each row includes a "Duplicate" action that triggers the duplicate-proposal flow (PROP-009).
- [ ] Each row includes a "Delete" action that triggers the delete-proposal flow with a confirmation prompt (PROP-008).
- [ ] The status value is displayed with a visual indicator (e.g., a badge with a distinct colour per status: Draft, Sent, Accepted, Rejected).
- [ ] The page loads the proposal list server-side (React Server Component) to avoid a loading flash on first render.

#### Technical Notes
- Per ADR-001 (Nx), the page lives in `apps/web` at `app/(protected)/proposals/page.tsx` under the protected route group.
- Per ADR-003 (Clerk), the server component uses `auth()` from `@clerk/nextjs/server` to obtain the session token and passes it in the `Authorization` header when calling `GET /proposals` on the Fastify API.
- Per ADR-002, the history page is strictly read-only — all mutations (duplicate, delete) are performed via the Fastify API endpoints (PROP-009, PROP-008) and not directly against the database.
- Format the `total` field using `Intl.NumberFormat` with the appropriate currency code from the proposal's first line item (or a default currency). This is a display concern only and does not affect the stored data.
- Per ADR-005, the `total` value returned by the API is a computed string; parse it for formatting in the UI but do not round or truncate the raw value.

#### Blockers
- PDR-001 Open Question 3: What proposal statuses are required? The status badge colours/labels in the UI depend on the agreed enum values. Deliver with the four statuses already defined (`DRAFT`, `SENT`, `ACCEPTED`, `REJECTED`); update labels/colours if the stakeholder adds more.
- Depends on: HIST-001 (API endpoint must exist), PROP-008 (delete), PROP-009 (duplicate).

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (History epic)
- ADRs: ADR-001 — Monorepo Tooling (Nx), ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk)

---

*Generated by Story Writer Agent.*
