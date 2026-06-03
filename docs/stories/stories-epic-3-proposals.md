# Stories — Proposals

**Number:** STORIES-003
**Date:** 2026-06-01
**Status:** Draft
**Source PDRs:** PDR-001 — AI Bid Assistant MVP
**ADRs consulted:** ADR-002 (Fastify REST API), ADR-003 (Clerk Auth), ADR-004 (Puppeteer PDF), ADR-005 (Snapshot Rate Card)
**Total stories:** 9

> These stories implement the Proposals epic from PDR-001: creating a proposal from a form, selecting services from the rate card, applying per-line price overrides, previewing the proposal in the browser, and exporting it as a PDF. They also cover duplicating an existing proposal. Stories are ordered by dependency: proposal CRUD and line management must be complete before preview and PDF export can be tested end-to-end.

---

## Epic: Proposals

### PROP-001 — Create a new proposal (header data)

**As a** user, **I want to** create a new proposal by filling in a form with client name, proposal date, and project description, **so that** I have a clean, correctly attributed starting point without copying anything from a previous document.

#### Acceptance Criteria
- [x] `POST /proposals` with a valid payload returns HTTP 201 with the new `Proposal` object including its server-generated `id`, `status: "DRAFT"`, and `createdAt`.
- [x] Unauthenticated request to `POST /proposals` returns 401.
- [x] Request with a malformed payload (e.g., missing `clientName`, blank `clientName`) returns 400 with a descriptive validation error message.
- [x] The `clientName` field must be non-empty; submitting a blank value shows an inline validation error before the request is sent.
- [x] The `date` field must be a valid ISO 8601 date string; submitting an invalid date returns 400.
- [x] After creation the user is navigated to the proposal detail/edit page for the newly created proposal.
- [x] Data is still present after a full page reload.

#### Technical Notes
- Per ADR-002 (Fastify), define a strict ajv JSON schema for `POST /proposals` with `required: ["clientName", "date"]` and `additionalProperties: false`.
- Per ADR-003 (Clerk), `userId` on the new `Proposal` is derived from the verified Clerk JWT — it is never accepted from the request body.
- New proposals are always created with `status: "DRAFT"` server-side regardless of any `status` value submitted in the request body.
- Per the data model (INFRA-004), `Proposal.description` is optional (`String?`).
- The `@repo/types` package must export a `CreateProposalDTO` type.

#### Blockers
- PDR-001 Open Question 3: What proposal statuses are required? The initial status of `DRAFT` is assumed safe; the full enum (`DRAFT | SENT | ACCEPTED | REJECTED`) is already defined in the Prisma schema (INFRA-004). This blocker affects the status-transition story (not yet scoped for MVP).

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Proposals epic)
- ADRs: ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk)

---

### PROP-002 — View and edit proposal header data

**As a** user, **I want to** view and edit the client name, date, and description of an existing proposal, **so that** I can correct mistakes in the header before sending the proposal to the client.

#### Acceptance Criteria
- [x] `GET /proposals/:id` returns HTTP 200 with the full `Proposal` object (header fields only, no lines) for a proposal that belongs to the authenticated user.
- [x] Unauthenticated request to `GET /proposals/:id` returns 401.
- [x] Request for a proposal that does not belong to the authenticated user returns HTTP 403.
- [x] Request for a non-existent proposal returns HTTP 404.
- [x] `PATCH /proposals/:id` with a valid partial payload returns HTTP 200 with the updated `Proposal`.
- [x] Request with a malformed payload for `PATCH /proposals/:id` returns 400 with a descriptive validation error message.
- [x] Edited values are reflected immediately in the UI without a full page reload.
- [x] Data is still present after a full page reload.

#### Technical Notes
- Per ADR-002 (Fastify), both `GET /proposals/:id` and `PATCH /proposals/:id` must verify that the authenticated user owns the proposal before returning or modifying data.
- Per ADR-003, ownership is checked by comparing `proposal.userId` against the `clerkUserId` resolved to an internal `User.id` via the `User` table.
- The `PATCH` endpoint must reject any attempt to change the `userId` or `status` fields through this endpoint (status transitions will be a separate concern).

#### Blockers
- None

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Proposals epic)
- ADRs: ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk)

---

### PROP-003 — Add a service line to a proposal from the rate card

**As a** user, **I want to** select a service from my rate card and add it as a line item to a proposal, **so that** I can build a quote quickly from predefined services without manually entering names and prices.

#### Acceptance Criteria
- [ ] `POST /proposals/:id/lines` with `{ serviceItemId, quantity }` returns HTTP 201 with the new `ProposalLine` including the snapshot `name`, `basePrice`, and `null` `overridePrice`.
- [ ] Unauthenticated request to `POST /proposals/:id/lines` returns 401.
- [ ] Request with a malformed payload (e.g., missing `serviceItemId`, non-integer `quantity`, `quantity < 1`) returns 400 with a descriptive validation error message.
- [ ] The `ProposalLine.name` in the database equals the `ServiceItem.name` at the time the line was added, not at any later time.
- [ ] The `ProposalLine.basePrice` in the database equals the `ServiceItem.basePrice` at the time the line was added.
- [ ] Modifying a service's base price in the rate card does not change the price shown on this proposal.
- [ ] Adding a line from an inactive service item returns HTTP 400 (inactive services are not selectable).
- [ ] Adding a line for a `serviceItemId` belonging to a different user returns HTTP 403.
- [ ] The service selector in the UI shows only active services from the rate card.

#### Technical Notes
- Per ADR-005 (Snapshot Semantics), the route handler must read `ServiceItem.name` and `ServiceItem.basePrice` at the moment of insertion and write them as plain columns on the new `ProposalLine` row. This is the critical invariant that prevents rate card changes from affecting existing proposals.
- Per ADR-002, the ajv schema for `POST /proposals/:id/lines` must require `serviceItemId` (string) and `quantity` (integer, minimum 1).
- The `serviceItemId` FK on `ProposalLine` is stored for analytics (per ADR-005) but must be treated as informational — the line's pricing is determined solely by its own `basePrice` / `overridePrice` columns.
- Per ADR-003, the route handler must verify that the target `Proposal` belongs to the authenticated user before inserting the line.

#### Blockers
- Depends on: RATE-001 (rate card API must exist to populate the service selector), PROP-001 (proposals must exist to add lines to).

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Proposals epic — service selection)
- ADRs: ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk), ADR-005 — Rate Card Data Model (Snapshot Semantics)

---

### PROP-004 — Override price on a proposal line item

**As a** user, **I want to** override the price of a single line item in a proposal, **so that** I can offer a discount or adjust the rate for this specific engagement without changing the global rate card.

#### Acceptance Criteria
- [ ] `PATCH /proposals/:proposalId/lines/:lineId` with `{ "overridePrice": <value> }` returns HTTP 200 with the updated `ProposalLine` showing the new `overridePrice`.
- [ ] Unauthenticated request to `PATCH /proposals/:proposalId/lines/:lineId` returns 401.
- [ ] Request with a malformed payload (e.g., negative `overridePrice`, non-numeric value) returns 400 with a descriptive validation error message.
- [ ] A request to modify a line belonging to a proposal owned by a different user returns HTTP 403.
- [ ] After overriding, the effective price displayed in the UI is `overridePrice`, not `basePrice`.
- [ ] Sending `{ "overridePrice": null }` clears the override and reverts the effective price to `basePrice`.
- [ ] Modifying a service's base price in the rate card does not change the price shown on this proposal.
- [ ] Data is still present after a full page reload.

#### Technical Notes
- Per ADR-005 (Snapshot Semantics), `effectivePrice = overridePrice ?? basePrice`. The `overridePrice` column is nullable; setting it to `null` restores the snapshot base price. The API must accept `null` as a valid value to support the "clear override" operation.
- Per ADR-002 (Fastify), the ajv schema should allow `overridePrice` to be either a positive number or `null` (use `anyOf: [{ type: "number", minimum: 0 }, { type: "null" }]`).
- The proposal total displayed in the UI must recalculate immediately after the override is saved (`SUM(COALESCE(overridePrice, basePrice) * quantity)` across all lines).
- Per ADR-003, ownership must be verified at the proposal level (the authenticated user must own the proposal that contains the line).

#### Blockers
- Depends on: PROP-003 (lines must exist before they can be overridden).

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Proposals epic — per-line price override)
- ADRs: ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk), ADR-005 — Rate Card Data Model (Snapshot Semantics)

---

### PROP-005 — Remove a line item from a proposal

**As a** user, **I want to** remove a service line from a proposal I am editing, **so that** I can correct mistakes or remove services that are not relevant to this engagement.

#### Acceptance Criteria
- [ ] `DELETE /proposals/:proposalId/lines/:lineId` returns HTTP 200 (or 204) and removes the `ProposalLine` from the database.
- [ ] Unauthenticated request to `DELETE /proposals/:proposalId/lines/:lineId` returns 401.
- [ ] A request to delete a line belonging to a proposal owned by a different user returns HTTP 403.
- [ ] A request to delete a non-existent line returns HTTP 404.
- [ ] After deletion the line disappears from the proposal in the UI without a full page reload.
- [ ] The proposal total recalculates correctly after the line is removed.

#### Technical Notes
- Per ADR-003, ownership must be verified at the proposal level before deleting the line.
- This is a hard delete (the `ProposalLine` row is permanently removed). Soft delete is not required because the proposal's price snapshot is already an immutable copy per ADR-005 — there is no historical accuracy concern for lines removed by the user intentionally.
- Per ADR-002, no request body is needed for a DELETE; the `proposalId` and `lineId` are path parameters only.

#### Blockers
- Depends on: PROP-003.

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Proposals epic)
- ADRs: ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk)

---

### PROP-006 — Live proposal preview

**As a** user, **I want to** preview the fully rendered proposal (including client details, all service lines, totals, and payment terms) in the browser before exporting, **so that** I can catch errors such as a wrong client name or incorrect price before sending the document to the client.

#### Acceptance Criteria
- [ ] The proposal preview page at `/proposals/:id/preview` is accessible only to the owner of that proposal; other authenticated users receive a 403-equivalent error page.
- [ ] The preview renders: company details, client name, proposal date, project description, an itemised service table (name, quantity, unit price, line total), grand total, and payment terms.
- [ ] The grand total equals `SUM(COALESCE(overridePrice, basePrice) * quantity)` across all lines and matches the value returned by the API.
- [ ] When a line's `overridePrice` is set, the preview shows the override price (not `basePrice`) for that line.
- [ ] The preview uses the same HTML/CSS template that Puppeteer uses for PDF generation (shared template, single source of truth).
- [ ] The preview updates within 2 seconds of any edit to the proposal header or a line item (no full page reload required — either polling or optimistic UI update is acceptable).
- [ ] Payment terms text is displayed; if the stakeholder has not yet configured payment terms, a default placeholder is shown.

#### Technical Notes
- Per ADR-004 (Puppeteer), the HTML/CSS template rendered in the browser preview must be identical to the one passed to `page.setContent()` in Puppeteer for PDF generation. This shared template lives in `apps/api` and is served as a rendered HTML fragment by `GET /proposals/:id/preview-html`, or alternatively the template is a React component in `apps/web` and the same component tree is serialised to HTML for Puppeteer. Either approach is acceptable; the key constraint is a single template, not two.
- Per ADR-005, the effective price for each line is `COALESCE(overridePrice, basePrice)` — computed at query time, never stored.
- Per ADR-003, the preview page must be protected; use `auth()` from `@clerk/nextjs/server` in the server component and forward the JWT to the Fastify API.
- Payment terms content is not yet defined by the stakeholder; use a hardcoded default for MVP (e.g., "Payment due within 14 days of invoice date").

#### Blockers
- PDR-001 Open Question 1: Should the PDF/preview include a company logo and brand colours? If yes, the HTML/CSS template in this story must accommodate a dynamic logo image. Delivering the preview without a logo is acceptable for the sprint, but the template should leave a placeholder `<div>` for the logo to avoid a breaking layout change later.
- Depends on: PROP-001, PROP-003, PROP-004 (proposal header and lines must be populated).

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Proposals epic — live preview)
- ADRs: ADR-004 — PDF Generation (Puppeteer), ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk), ADR-005 — Rate Card Data Model

---

### PROP-007 — Export proposal to PDF

**As a** user, **I want to** export a proposal as a PDF file that I can attach to an email and send directly to the client, **so that** I have a professional, ready-to-send document without any further editing.

#### Acceptance Criteria
- [ ] `POST /proposals/:id/export` returns HTTP 200 with `Content-Type: application/pdf` and the PDF as the response body.
- [ ] Unauthenticated request to `POST /proposals/:id/export` returns 401.
- [ ] A request to export a proposal belonging to a different user returns HTTP 403.
- [ ] PDF generates in under 5 seconds for a proposal with up to 20 line items.
- [ ] PDF contains all required sections: company details, client details, itemised service table, total, payment terms.
- [ ] The PDF appearance matches the browser preview (same layout, same prices, same totals).
- [ ] Clicking "Export PDF" in the UI downloads the file to the user's device with a meaningful filename (e.g., `proposal-<clientName>-<date>.pdf`).
- [ ] Request with a malformed payload (if any request body is used) returns 400 with a descriptive validation error message.

#### Technical Notes
- Per ADR-004 (Puppeteer), PDF generation runs inside the Fastify API service on Railway using `puppeteer` (or `puppeteer-core` with system Chromium). Launch Chromium with `--no-sandbox --disable-setuid-sandbox` flags for the Railway Linux container environment (set up in INFRA-005).
- Per ADR-004, Chromium must already be running (kept warm) at the time of the request to meet the 5-second criterion. The minimum Railway instance count of 1 (configured in INFRA-005) prevents cold-start latency from exceeding the criterion on the first request.
- Per ADR-004, the HTML/CSS template passed to `page.setContent()` must be the same template used by the browser preview (PROP-006) — a single source of truth.
- Per ADR-002, the route handler must stream the PDF buffer directly as the HTTP response body; do not write it to disk on the server.
- Per ADR-003, ownership must be verified before generating the PDF.
- Consider adding a browser-level pool (e.g., a single shared `Browser` instance per Fastify process) rather than launching a new browser per request, to reduce per-request latency.

#### Blockers
- PDR-001 Open Question 1: Should the PDF include a company logo? If yes, the HTML/CSS template must support a dynamic `<img>` tag with a logo URL. Delivering without a logo is acceptable for MVP.
- Depends on: INFRA-005 (Docker image with Chromium), PROP-006 (shared HTML/CSS template).

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Proposals epic — PDF export, acceptance criteria)
- ADRs: ADR-004 — PDF Generation (Puppeteer), ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk)

---

### PROP-008 — Delete a proposal

**As a** user, **I want to** delete a proposal I no longer need, **so that** my proposal list stays clean and only contains relevant engagements.

#### Acceptance Criteria
- [ ] `DELETE /proposals/:id` returns HTTP 200 (or 204) and permanently removes the `Proposal` and all its associated `ProposalLine` records.
- [ ] Unauthenticated request to `DELETE /proposals/:id` returns 401.
- [ ] A request to delete a proposal belonging to a different user returns HTTP 403.
- [ ] A request to delete a non-existent proposal returns HTTP 404.
- [ ] A confirmation prompt is shown in the UI before the delete request is sent.
- [ ] After deletion, the proposal no longer appears in the proposal history list without a full page reload.

#### Technical Notes
- Per ADR-002 (Fastify), cascade-delete associated `ProposalLine` rows in the same transaction as the `Proposal` delete to avoid orphaned line records. Configure `onDelete: Cascade` on the `ProposalLine.proposalId` FK in the Prisma schema.
- Per ADR-003, ownership must be verified before the delete is executed.
- This is a hard delete; soft-delete is not required for the MVP (no audit trail requirement defined in PDR-001).

#### Blockers
- None

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Proposals epic)
- ADRs: ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk)

---

### PROP-009 — Duplicate an existing proposal

**As a** user, **I want to** duplicate an existing proposal as the starting point for a new one, **so that** I don't have to start from scratch for a similar engagement and can reuse the client details and service lines.

#### Acceptance Criteria
- [ ] `POST /proposals/:id/duplicate` returns HTTP 201 with a new `Proposal` object that is a copy of the source proposal.
- [ ] Unauthenticated request to `POST /proposals/:id/duplicate` returns 401.
- [ ] A request to duplicate a proposal belonging to a different user returns HTTP 403.
- [ ] A request to duplicate a non-existent proposal returns HTTP 404.
- [ ] The duplicated proposal has the status `DRAFT` regardless of the source proposal's status.
- [ ] The duplicated proposal copies all `ProposalLine` records (name, basePrice, overridePrice, quantity) from the source proposal.
- [ ] The duplicated proposal's `clientName`, `date`, and `description` are copied from the source.
- [ ] Modifying a service's base price in the rate card does not change the price shown on the duplicated proposal (snapshot semantics are preserved in the copy).
- [ ] After duplication the user is navigated to the edit page for the new (duplicated) proposal.
- [ ] Data is still present after a full page reload.

#### Technical Notes
- Per ADR-005 (Snapshot Semantics), duplicating a proposal must copy the `ProposalLine` rows verbatim — including their `name`, `basePrice`, and `overridePrice` snapshot values. The duplicate must not re-read prices from the current rate card, as the rate card may have changed since the source proposal was created.
- Per ADR-002, the duplication logic runs in the Fastify API in a single Prisma transaction: create the new `Proposal`, then bulk-insert all copied `ProposalLine` rows in the same transaction.
- Per ADR-003, ownership of the source proposal must be verified before duplication.
- The new proposal's `date` can be pre-filled with the current date to prompt the user to update it, or copied verbatim — either is acceptable for MVP. Default to today's date for the duplicate.

#### Blockers
- Depends on: PROP-001, PROP-003 (proposals with lines must exist before duplication is testable end-to-end).

#### Links
- PDR: PDR-001 — AI Bid Assistant MVP (Proposals epic — duplicate proposal)
- ADRs: ADR-002 — Dedicated Fastify REST API, ADR-003 — Authentication Strategy (Clerk), ADR-005 — Rate Card Data Model (Snapshot Semantics)

---

*Generated by Story Writer Agent.*
