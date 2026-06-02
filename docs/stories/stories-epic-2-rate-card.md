# Stories — Rate Card

**Number:** STORIES-002
**Date:** 2026-06-01
**Status:** Draft
**Source PDRs:** PDR-001 — AI Bid Assistant MVP
**ADRs consulted:** ADR-002 (Fastify REST API), ADR-003 (Clerk Auth), ADR-005 (Snapshot Rate Card)
**Total stories:** 5

> These stories implement the Rate Card epic from PDR-001: the ability to create, read, update, and delete service items that form the single source of truth for pricing. Because all proposal line items depend on rate card data, this epic must be delivered before the Proposals epic. Each story maps to one discrete CRUD operation or UI surface so a single developer can complete it within 1–3 days.

---

## Epic: Rate Card

### RATE-001 — List all rate card service items

**As a** user, **I want to** see a list of all services in my rate card showing name, description, base price, currency, and active status, **so that** I have a clear overview of all available services before creating or editing a proposal.

#### Acceptance Criteria
- [x] `GET /rate-card` returns HTTP 200 with a JSON array of all `ServiceItem` records belonging to the authenticated user.
- [x] Each item in the response includes: `id`, `name`, `description`, `basePrice`, `currency`, `active`, `createdAt`.
- [x] Unauthenticated request to `GET /rate-card` returns 401.
- [x] If the user has no service items, the endpoint returns HTTP 200 with an empty array (not 404).
- [x] The UI renders the list in a table or card layout showing all fields listed above.
- [x] Inactive services are visually distinguished from active services in the UI (e.g., greyed out or labelled).
- [x] Data is still present after a full page reload.

#### Technical Notes
- Per ADR-002 (Fastify), the route handler must validate the response shape with a Fastify JSON schema to prevent leaking unexpected fields.
- Per ADR-003 (Clerk), the route must extract `clerkUserId` from the verified JWT (set by the Fastify Clerk middleware from INFRA-003) and scope the query to `WHERE userId = <internal user id>`.
- Per ADR-005 (Snapshot Semantics), `ServiceItem.basePrice` is a `Decimal` in Prisma; serialise it as a string in the JSON response to avoid floating-point precision issues on the client.
- The `@repo/types` package must export the `ServiceItemDTO` type used in both the API response schema and the Next.js frontend fetch call.

#### Blockers
- PDR-001 Open Question 2: Currency support (PLN only vs. multi-currency) affects whether the `currency` field is a fixed enum or a free-form string in the UI and API response. The list view can be delivered with `currency` as a plain string; this blocker affects RATE-002 (create form).

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Rate Card epic)
- ADRs: ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk), ADR-005 — Rate Card Data Model

---

### RATE-002 — Create a new rate card service item

**As a** user, **I want to** add a new service to my rate card by providing a name, optional description, base price, and currency, **so that** I can expand the list of available services for future proposals.

#### Acceptance Criteria
- [x] `POST /rate-card` with a valid payload returns HTTP 201 with the newly created `ServiceItem` including its server-generated `id` and `createdAt`.
- [x] Unauthenticated request to `POST /rate-card` returns 401.
- [x] Request with a malformed payload (e.g., missing `name`, negative `basePrice`, non-numeric `basePrice`) returns 400 with a descriptive validation error message.
- [x] The newly created service appears in the rate card list without requiring a manual page refresh.
- [x] The `name` field must be non-empty; submitting a blank name shows an inline validation error in the UI before the request is sent.
- [x] The `basePrice` must be greater than 0; submitting 0 or a negative value shows an inline validation error.
- [x] A new service is created with `active: true` by default.
- [x] Data is still present after a full page reload.

#### Technical Notes
- Per ADR-002 (Fastify), define a strict ajv JSON schema for the `POST /rate-card` request body with `required: ["name", "basePrice"]` and `additionalProperties: false`.
- Per ADR-005, `basePrice` is stored as Prisma `Decimal`; accept it as a string or number in the request body and parse it carefully to avoid floating-point drift.
- Per ADR-003, the `userId` on the new `ServiceItem` is derived from the verified Clerk JWT, never from the request body — the client must not be trusted to supply their own user ID.
- The `@repo/types` package must export a `CreateServiceItemDTO` for use in both the API schema and the frontend form submission.

#### Blockers
- PDR-001 Open Question 2: Which currencies are supported? This determines whether the currency field in the create form is a free-text input or a dropdown with fixed options (PLN / EUR / GBP). The story can be delivered with a free-text field defaulting to "PLN" as a temporary solution.

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Rate Card epic)
- ADRs: ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk), ADR-005 — Rate Card Data Model

---

### RATE-003 — Edit an existing rate card service item

**As a** user, **I want to** edit the name, description, base price, or currency of an existing service in my rate card, **so that** I can correct errors or update pricing without deleting and recreating the service.

#### Acceptance Criteria
- [x] `PATCH /rate-card/:id` with a valid partial payload returns HTTP 200 with the updated `ServiceItem`.
- [x] Unauthenticated request to `PATCH /rate-card/:id` returns 401.
- [x] Request with a malformed payload returns 400 with a descriptive validation error message.
- [x] A request to update a service item that belongs to a different user returns HTTP 403 (not 404, to avoid leaking existence).
- [x] A request to update a non-existent service item returns HTTP 404.
- [x] After saving, the updated values appear immediately in the rate card list without a full page reload.
- [x] Modifying a service's base price in the rate card does NOT change the price shown on any existing proposal that previously used that service.

#### Technical Notes
- Per ADR-005 (Snapshot Semantics), the core invariant of the system is that editing `ServiceItem.basePrice` must not affect any existing `ProposalLine.basePrice`. This is guaranteed structurally because `ProposalLine` stores its own copy, but the acceptance criterion must be verified explicitly in testing.
- Per ADR-002 (Fastify), use a `PATCH` (partial update) rather than `PUT` (full replacement) so the client only needs to send changed fields. Define a Fastify ajv schema with all fields optional but `minProperties: 1` to reject empty patch bodies.
- Per ADR-003, the ownership check (`serviceItem.userId === authenticatedUserId`) must be performed in the route handler before the Prisma update call.
- The edit form in the UI should be pre-populated with the current values fetched from the API; the form submission sends only changed fields.

#### Blockers
- None

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Rate Card epic)
- ADRs: ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk), ADR-005 — Rate Card Data Model

---

### RATE-004 — Deactivate (soft-delete) a rate card service item

**As a** user, **I want to** deactivate a service in the rate card rather than permanently deleting it, **so that** existing proposals that reference that service continue to display the correct name and price while the service no longer appears as a selectable option on new proposals.

#### Acceptance Criteria
- [ ] `DELETE /rate-card/:id` returns HTTP 200 and sets `ServiceItem.active = false` on the target record (soft delete — the row is not removed from the database).
- [ ] Unauthenticated request to `DELETE /rate-card/:id` returns 401.
- [ ] A request to deactivate a service belonging to a different user returns HTTP 403.
- [ ] A request to deactivate a non-existent service returns HTTP 404.
- [ ] After deactivation, the service no longer appears in the service-selection dropdown when building a new proposal (PROP-003 story).
- [ ] After deactivation, any existing `ProposalLine` that references the deactivated service continues to display the correct name and price on the proposal detail view.
- [ ] The deactivated service is still visible in the rate card management list (distinguished visually as inactive) so it can be reactivated if needed.

#### Technical Notes
- Per ADR-005 (Snapshot Semantics), `ProposalLine.serviceItemId` is a nullable soft FK. Deactivating a `ServiceItem` does NOT nullify or change any existing `ProposalLine` records — the snapshot (`name`, `basePrice`) on each line is unchanged. This is the structural guarantee; no cascading updates are needed.
- Per ADR-002 (Fastify), use HTTP `DELETE` method on `/rate-card/:id` even though the operation is a soft delete. Return the updated `ServiceItem` (with `active: false`) in the response body so the frontend can optimistically update the list.
- Per ADR-003, ownership must be verified before executing the update.
- A future "reactivate" action can be implemented as `PATCH /rate-card/:id` with `{ "active": true }` — no separate endpoint needed.

#### Blockers
- None

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Rate Card epic)
- ADRs: ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk), ADR-005 — Rate Card Data Model

---

### RATE-005 — Rate card management UI page

**As a** user, **I want to** manage my entire rate card from a single dedicated page in the application, **so that** I can create, edit, and deactivate services without leaving the rate card context.

#### Acceptance Criteria
- [ ] The `/rate-card` page is accessible only to authenticated users; unauthenticated access redirects to the Clerk sign-in page.
- [ ] The page displays the full rate card list (from RATE-001) with inline "Edit" and "Deactivate" actions per row.
- [ ] Clicking "Edit" opens an inline form or modal pre-populated with the service's current values (RATE-003 behaviour).
- [ ] Clicking "Deactivate" triggers a confirmation prompt before sending the deactivation request; confirming executes the soft delete (RATE-004 behaviour).
- [ ] An "Add service" button opens a form for creating a new service (RATE-002 behaviour).
- [ ] All create, edit, and deactivate actions reflect immediately in the list without requiring a full page reload.
- [ ] Form submission errors (validation failures from the API) are displayed to the user inline, not silently swallowed.

#### Technical Notes
- Per ADR-001 (Nx), the UI lives in `apps/web` under a Next.js App Router route at `app/(protected)/rate-card/page.tsx`.
- Use React Server Components for the initial page load to fetch the rate card list server-side. Mutations (create, edit, deactivate) can use client-side fetch or a Next.js Server Action — choose whichever pattern is consistent with the rest of `apps/web`.
- Per ADR-003, the server component must use `auth()` from `@clerk/nextjs/server` to obtain the session token and forward it to the Fastify API in the `Authorization` header.
- Per ADR-002, all data mutations go through the Fastify API endpoints (RATE-002, RATE-003, RATE-004) — the Next.js frontend must not write directly to the database.

#### Blockers
- Depends on: RATE-001, RATE-002, RATE-003, RATE-004 (API endpoints must exist before this UI page can call them).
- INFRA-006 must be complete for the auth redirect to work.

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Rate Card epic)
- ADRs: ADR-001 — Monorepo Tooling (Nx), ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk)

---

*Generated by Story Writer Agent.*
