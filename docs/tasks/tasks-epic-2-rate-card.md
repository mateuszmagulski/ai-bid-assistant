# Tasks — Rate Card

**Number:** TASKS-002
**Date:** 2026-06-01
**Status:** Draft
**Source Stories:** docs/stories/stories-epic-2-rate-card.md (STORIES-002)
**Total tasks:** 16

> Developer tasks for the Rate Card epic: shared DTOs, all four CRUD API endpoints (list, create, edit, deactivate) with Clerk ownership scoping, and the rate card management UI page in Next.js — all building on the INFRA epic foundation.

---

## Story: RATE-001 — List all rate card service items

### RATE-001-T1 — Define `ServiceItemDTO` and `CreateServiceItemDTO` in `@repo/types`

**Story:** RATE-001 — List all rate card service items
**Type:** Shared Types
**Status:** Ready

#### What to implement
In `libs/types/src/index.ts` (or a dedicated `libs/types/src/rate-card.ts` re-exported from `index.ts`), define and export:
`ServiceItemDTO { id: string; name: string; description: string | null; basePrice: string; active: boolean; createdAt: string; }` — note `basePrice` is `string` to avoid floating-point precision loss when serialising Prisma `Decimal`. Also export `CreateServiceItemDTO { name: string; description?: string; basePrice: string | number; }` and `UpdateServiceItemDTO { name?: string; description?: string | null; basePrice?: string | number; active?: boolean; }`. Currency is hardcoded to `"PLN"` internally and is not part of any DTO. Run `npx nx build types` to confirm the types compile.

#### Done when
`npx nx build types` succeeds, and both `apps/api` and `apps/web` can import `ServiceItemDTO` from `@repo/types` without TypeScript errors.

#### Blocked by
None

---

### RATE-001-T2 — Implement `GET /rate-card` route handler

**Story:** RATE-001 — List all rate card service items
**Type:** Backend
**Status:** Ready

#### What to implement
Create `apps/api/src/routes/rate-card.ts` exporting a Fastify plugin. Register `GET /rate-card` with a Fastify response JSON schema matching `ServiceItemDTO[]` (with `additionalProperties: false` to prevent leaking internal fields like `userId`). In the handler: resolve the internal `User.id` from `request.clerkUserId` via `db.user.findUnique({ where: { clerkId: request.clerkUserId } })` — create the user record if it doesn't exist (`upsert`). Query `db.serviceItem.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } })`. Serialise `basePrice` using `.toString()` on the Prisma `Decimal` before returning. Register this plugin on the Fastify instance in `main.ts`.

#### Done when
`GET /rate-card` with a valid Clerk JWT returns HTTP 200 with a JSON array (empty array `[]` for a new user), each item matching the `ServiceItemDTO` shape, and an unauthenticated request returns HTTP 401.

#### Blocked by
None

---

### RATE-001-T3 — Add user upsert helper to resolve Clerk ID to internal User

**Story:** RATE-001 — List all rate card service items
**Type:** Backend
**Status:** Ready

#### What to implement
Create `apps/api/src/lib/get-or-create-user.ts` exporting `getOrCreateUser(clerkId: string): Promise<User>`. This function wraps `db.user.upsert({ where: { clerkId }, update: {}, create: { clerkId } })`. This prevents race conditions on first sign-in and avoids duplicating the upsert logic in every route handler. Import and use this helper in `apps/api/src/routes/rate-card.ts` (and all subsequent route handlers). The function must be idempotent — calling it twice with the same `clerkId` must return the same `User` record.

#### Done when
Calling `getOrCreateUser('test_clerk_id')` twice in sequence returns the same `User.id` both times — verified with a manual Prisma studio check or a quick integration test.

#### Blocked by
None

---

## Story: RATE-002 — Create a new rate card service item

### RATE-002-T1 — Implement `POST /rate-card` route handler

**Story:** RATE-002 — Create a new rate card service item
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/rate-card.ts`, register `POST /rate-card`. Define an ajv body schema: `{ type: 'object', required: ['name', 'basePrice'], additionalProperties: false, properties: { name: { type: 'string', minLength: 1 }, description: { type: 'string' }, basePrice: { type: 'number', exclusiveMinimum: 0 } } }`. In the handler: call `getOrCreateUser(request.clerkUserId)`, then call `db.serviceItem.create({ data: { userId, name, description, basePrice: new Prisma.Decimal(basePrice), active: true } })`. Currency is not accepted from the request body — the `currency` field is set internally by the database default (`"PLN"`). Return HTTP 201 with the created item serialised as `ServiceItemDTO` (converting `basePrice` to string). Per ADR-003, `userId` is never read from the request body.

#### Done when
`POST /rate-card` with `{ "name": "Web Design", "basePrice": 150 }` returns HTTP 201 with the full `ServiceItemDTO` including a server-generated `id` and `createdAt`, and the record appears in `npx prisma studio`.

#### Blocked by
None — decision: PLN only, hardcoded. `currency` is never in the request body.

---

## Story: RATE-003 — Edit an existing rate card service item

### RATE-003-T1 — Implement `PATCH /rate-card/:id` route handler

**Story:** RATE-003 — Edit an existing rate card service item
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/rate-card.ts`, register `PATCH /rate-card/:id`. Define an ajv body schema with all fields optional (`name?`, `description?`, `basePrice?`, `active?`) and `minProperties: 1` to reject empty patch bodies. In the handler: call `getOrCreateUser`, load `db.serviceItem.findUnique({ where: { id: params.id } })`, return 404 if not found. Compare `serviceItem.userId !== user.id` and return 403 if ownership fails. Execute `db.serviceItem.update({ where: { id }, data: { ...patch, basePrice: patch.basePrice ? new Prisma.Decimal(patch.basePrice) : undefined } })`. Return HTTP 200 with the updated `ServiceItemDTO`. The ownership check must run before the update call.

#### Done when
`PATCH /rate-card/:id` with `{ "basePrice": 200 }` returns HTTP 200 with updated data; a request by a different user's JWT returns 403; a request for a non-existent ID returns 404.

#### Blocked by
None

---

## Story: RATE-004 — Deactivate (soft-delete) a rate card service item

### RATE-004-T1 — Implement `DELETE /rate-card/:id` route handler (soft delete)

**Story:** RATE-004 — Deactivate (soft-delete) a rate card service item
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/rate-card.ts`, register `DELETE /rate-card/:id`. The handler follows the same ownership-check pattern as `PATCH`: load item, return 404 if not found, return 403 if owned by another user. Execute `db.serviceItem.update({ where: { id }, data: { active: false } })` — this is a soft delete, not a hard `delete`. Return HTTP 200 with the updated `ServiceItemDTO` (showing `active: false`) so the frontend can optimistically update the list. Per ADR-005, no changes are made to any `ProposalLine` records; the snapshot remains intact.

#### Done when
`DELETE /rate-card/:id` sets `active: false` on the target row (confirmed in Prisma studio), returns the updated item with `active: false` in the response body, and existing `ProposalLine` records that reference this `serviceItemId` are unaffected.

#### Blocked by
None

---

## Story: RATE-005 — Rate card management UI page

### RATE-005-T1 — Create rate card API client functions in `apps/web`

**Story:** RATE-005 — Rate card management UI page
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/src/lib/rate-card-api.ts` exporting typed fetch functions that call the Fastify API: `listServiceItems(): Promise<ServiceItemDTO[]>`, `createServiceItem(data: CreateServiceItemDTO): Promise<ServiceItemDTO>`, `updateServiceItem(id: string, data: UpdateServiceItemDTO): Promise<ServiceItemDTO>`, `deactivateServiceItem(id: string): Promise<ServiceItemDTO>`. Each function uses `apiFetch` from `apps/web/src/lib/api-client.ts` for server-side calls, but also provides a raw `fetch`-based version for client-side mutations (passing the Clerk token from `useAuth().getToken()`). Import `ServiceItemDTO`, `CreateServiceItemDTO`, `UpdateServiceItemDTO` from `@repo/types`.

#### Done when
`listServiceItems()` called from a Next.js server component returns a typed `ServiceItemDTO[]` array with no TypeScript errors and matching data from the running Fastify API.

#### Blocked by
None

---

### RATE-005-T2 — Build rate card list server component at `/rate-card`

**Story:** RATE-005 — Rate card management UI page
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/app/(protected)/rate-card/page.tsx` as a React Server Component. Call `listServiceItems()` from the server to fetch data on initial render (no loading flash). Render a `<RateCardTable>` client component (created in T3) passing the fetched items as props. The page must call `auth()` from `@clerk/nextjs/server` — the `(protected)` route group's `clerkMiddleware` ensures a redirect happens before this point if the user is unauthenticated. Inactive items must be visually distinguished (e.g., `opacity-50` or a greyed-out row with an "Inactive" badge).

#### Done when
Navigating to `/rate-card` while authenticated renders the list of service items server-side, inactive items appear visually distinct from active items, and the page content is present in the HTML source (not loaded via client-side fetch on first render).

#### Blocked by
None

---

### RATE-005-T3 — Build `RateCardTable` client component with inline edit and deactivate actions

**Story:** RATE-005 — Rate card management UI page
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/src/components/rate-card/RateCardTable.tsx` as a `'use client'` component. Accept `initialItems: ServiceItemDTO[]` as a prop. Maintain local state with `useState`. Render a table with columns: Name, Description, Base Price, Status, and Actions. Each row has an "Edit" button that toggles an inline edit form (pre-populated with current values) and a "Deactivate" button. Deactivate shows a `window.confirm` prompt before calling `deactivateServiceItem(id)` and updating local state optimistically. Edit form submission calls `updateServiceItem(id, patch)` and updates the row in state. API validation errors returned from the Fastify API are displayed as inline text beneath the relevant field, not silently ignored.

#### Done when
Clicking "Edit" on a row reveals a pre-populated inline form; saving it updates the row in the table without a page reload. Clicking "Deactivate" shows a confirmation prompt; confirming sets the row to visually inactive without a page reload. API errors appear inline.

#### Blocked by
None

---

### RATE-005-T4 — Build "Add service" form component

**Story:** RATE-005 — Rate card management UI page
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/src/components/rate-card/AddServiceForm.tsx` as a `'use client'` component. The form includes controlled inputs for: `name` (required, non-empty), `description` (optional), `basePrice` (required, must be > 0). No currency input — PLN is hardcoded. Implement client-side validation before the API call: show an inline error under `name` if blank, and under `basePrice` if zero or negative. On successful submission, call `createServiceItem(data)`, invoke an `onCreated(newItem: ServiceItemDTO)` callback prop to update the parent table's state, and reset the form. Render an "Add service" button on the `/rate-card` page that toggles the form open/closed. API errors from the Fastify API are displayed inline beneath the form.

#### Done when
Submitting the "Add service" form with valid data creates a new row in the table immediately without a page reload; submitting with a blank name or non-positive price shows inline validation errors before any API call is made.

#### Blocked by
None — decision: PLN only, hardcoded. No currency input in the form.

---

### RATE-005-T5 — Write integration tests for rate card API routes

**Story:** RATE-005 — Rate card management UI page
**Type:** Test
**Status:** Ready

#### What to implement
Create `apps/api/src/routes/rate-card.test.ts` using Fastify's `inject` method (no real HTTP server needed). Set up a test Fastify instance with a test database connection (use a separate `TEST_DATABASE_URL` pointing to a local test PostgreSQL database or use `@prisma/client` with a jest `beforeEach` that truncates tables). Write tests covering: (1) `GET /rate-card` returns 200 with empty array for new user; (2) `POST /rate-card` with valid payload returns 201 with correct shape; (3) `POST /rate-card` with missing `name` returns 400; (4) `PATCH /rate-card/:id` by wrong user returns 403; (5) `DELETE /rate-card/:id` sets `active: false` and does not delete the row; (6) unauthenticated requests to all four routes return 401. Mock `verifyToken` from `@clerk/backend` to return a fixed `clerkUserId`.

#### Done when
`npx nx test api` runs all six test cases and passes with zero failures.

#### Blocked by
None

---

## Story: RATE-001-to-RATE-004 (cross-cutting) — Snapshot invariant test

### RATE-004-T2 — Verify rate card edit does not affect existing ProposalLine prices

**Story:** RATE-003 — Edit an existing rate card service item
**Type:** Test
**Status:** Ready

#### What to implement
In `apps/api/src/routes/rate-card.test.ts` (or a dedicated `apps/api/src/routes/snapshot.test.ts`), write an integration test that: (1) creates a `ServiceItem` with `basePrice: 100`; (2) creates a `Proposal` with a `ProposalLine` copying that price (simulating PROP-003 logic by inserting a `ProposalLine` row directly with `basePrice: 100`); (3) calls `PATCH /rate-card/:id` to update `basePrice` to `200`; (4) re-fetches the `ProposalLine` directly from the database and asserts `basePrice` is still `100`. This test validates the core ADR-005 snapshot invariant at the integration level.

#### Done when
The test passes, confirming that `PATCH /rate-card/:id` changes `ServiceItem.basePrice` to 200 but leaves the existing `ProposalLine.basePrice` unchanged at 100.

#### Blocked by
None

---

*Generated by Task Writer Agent.*
