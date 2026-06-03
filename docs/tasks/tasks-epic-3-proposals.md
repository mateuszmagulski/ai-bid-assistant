# Tasks — Proposals

**Number:** TASKS-003
**Date:** 2026-06-01
**Status:** Draft
**Source Stories:** docs/stories/stories-epic-3-proposals.md (STORIES-003)
**Total tasks:** 30

> Developer tasks for the Proposals epic: shared DTOs, proposal CRUD API, line item management with snapshot semantics, proposal header editing, live HTML/CSS preview template, PDF export via Puppeteer, proposal deletion, and duplication — covering all nine proposal stories.

---

## Story: PROP-001 — Create a new proposal (header data)

### PROP-001-T1 — Define proposal DTOs in `@repo/types`

**Story:** PROP-001 — Create a new proposal (header data)
**Type:** Shared Types
**Status:** Ready

#### What to implement
In `libs/types/src/proposals.ts` (re-exported from `libs/types/src/index.ts`), define and export: `ProposalStatus` as a string union `'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED'`; `ProposalDTO { id: string; clientName: string; date: string; description: string | null; status: ProposalStatus; createdAt: string; }` (header fields only, no lines); `CreateProposalDTO { clientName: string; date: string; description?: string; }`; `UpdateProposalDTO { clientName?: string; date?: string; description?: string | null; }`. Run `npx nx build types` to confirm compilation.

#### Done when
`npx nx build types` succeeds and `ProposalDTO`, `CreateProposalDTO`, `UpdateProposalDTO`, `ProposalStatus` are importable from `@repo/types` in both `apps/api` and `apps/web` without TypeScript errors.

#### Blocked by
None — decision: five statuses `DRAFT | SENT | ACCEPTED | REJECTED | EXPIRED`. Non-`DRAFT` proposals are read-only; all mutation endpoints must return 409 if `status !== 'DRAFT'`.

---

### PROP-001-T2 — Implement `POST /proposals` route handler

**Story:** PROP-001 — Create a new proposal (header data)
**Type:** Backend
**Status:** Ready

#### What to implement
Create `apps/api/src/routes/proposals.ts` exporting a Fastify plugin. Register `POST /proposals` with an ajv body schema: `{ type: 'object', required: ['clientName', 'date'], additionalProperties: false, properties: { clientName: { type: 'string', minLength: 1 }, date: { type: 'string', format: 'date' }, description: { type: 'string' } } }`. In the handler: call `getOrCreateUser(request.clerkUserId)`, create `db.proposal.create({ data: { userId, clientName, date: new Date(body.date), description, status: 'DRAFT' } })`. Never read `status` or `userId` from the request body. Return HTTP 201 with a `ProposalDTO`-shaped response. Register this plugin on the Fastify instance in `main.ts`.

#### Done when
`POST /proposals` with `{ "clientName": "Acme Corp", "date": "2026-06-15" }` returns HTTP 201 with `status: "DRAFT"` and a server-generated `id`; submitting a blank `clientName` or invalid date returns 400; unauthenticated request returns 401.

#### Blocked by
None

---

### PROP-001-T3 — Build "New proposal" form page in Next.js

**Story:** PROP-001 — Create a new proposal (header data)
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/src/lib/proposals-api.ts` with a `createProposal(data: CreateProposalDTO): Promise<ProposalDTO>` client function. Create `apps/web/app/(protected)/proposals/new/page.tsx` as a `'use client'` component rendering a form with fields: `clientName` (text, required), `date` (date input, required, defaulting to today), `description` (textarea, optional). Implement client-side validation: show inline error if `clientName` is blank before sending the request. On successful submission, call `createProposal(data)` and use `router.push('/proposals/' + newProposal.id + '/edit')` to navigate to the new proposal's edit page. Display API validation errors (400 responses) inline beneath the relevant field.

#### Done when
Submitting the "New proposal" form with valid data creates a proposal and navigates to its edit page; submitting with a blank client name shows an inline error and does not call the API.

#### Blocked by
None

---

## Story: PROP-002 — View and edit proposal header data

### PROP-002-T1 — Implement `GET /proposals/:id` and `PATCH /proposals/:id` route handlers

**Story:** PROP-002 — View and edit proposal header data
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/proposals.ts`, register `GET /proposals/:id` and `PATCH /proposals/:id`. For `GET`: load `db.proposal.findUnique({ where: { id } })`, return 404 if not found, return 403 if `proposal.userId !== user.id`, return 200 with `ProposalDTO`. For `PATCH`: define an ajv body schema with all fields optional (`clientName?`, `date?`, `description?`) and `minProperties: 1`; explicitly exclude `status` and `userId` from the schema using `additionalProperties: false`. Apply the ownership check, then check `proposal.status === 'DRAFT'` — if not, return HTTP 409 with `{ message: 'Only DRAFT proposals can be edited.' }`. Execute `db.proposal.update` only if the proposal is DRAFT. Return 200 with the updated `ProposalDTO`. Status changes are handled by a dedicated `PATCH /proposals/:id/status` endpoint (see backlog).

#### Done when
`GET /proposals/:id` returns the proposal for its owner, 403 for another user, and 404 for a non-existent ID. `PATCH /proposals/:id` with `{ "clientName": "New Name" }` returns 200 with updated data; including `{ "status": "SENT" }` in the body returns 400 (rejected by `additionalProperties: false`).

#### Blocked by
None

---

### PROP-002-T2 — Build proposal edit page with header form

**Story:** PROP-002 — View and edit proposal header data
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/app/(protected)/proposals/[id]/edit/page.tsx`. This is a server component that fetches the proposal via `apiFetch('/proposals/' + id)` and passes data to a `<ProposalEditForm>` client component. Create `apps/web/src/components/proposals/ProposalEditForm.tsx` as a `'use client'` component that renders the header fields (`clientName`, `date`, `description`) in editable inputs. On field blur or form submit, call `updateProposal(id, changedFields)` from `proposals-api.ts`. Updated values must reflect in the UI without a full page reload. Show inline errors for any 400 responses from the API.

#### Design

**Layout:** Full-width form card centered on page (`max-w-2xl`), white background, `rounded-2xl`, `shadow-sm`, padding `p-8`.

**Header row:** "Edit Proposal" heading (`text-2xl font-semibold`) on the left; proposal status badge (`DRAFT` / `SENT` / `ACCEPTED` / `REJECTED` / `EXPIRED`) as a pill chip on the right (gray=DRAFT, blue=SENT, green=ACCEPTED, red=REJECTED, yellow=EXPIRED).

**Fields:**
- `clientName` — text input, label "Client name", full width
- `date` — date picker input, label "Proposal date", half width
- `description` — textarea (4 rows), label "Description", full width, optional

Each field: `label` above input, `text-sm text-gray-500` label style, input `border border-gray-200 rounded-lg px-3 py-2 w-full focus:ring-2 focus:ring-indigo-500`.

**Inline errors:** red `text-sm text-red-600` below the relevant field, visible only on 400 responses.

**Actions row** (bottom-right, `mt-6 flex justify-end gap-3`):
- "Cancel" — ghost button, navigates back to `/proposals/[id]`
- "Save changes" — primary indigo button, disabled + spinner while request is in-flight

**Toast on success:** "Proposal updated" (`sonner` toast, bottom-right).

#### Done when
Editing `clientName` and saving updates the displayed value immediately without a page reload, and the updated value persists after a manual page refresh.

#### Blocked by
None

---

### PROP-002-T3 — Implement `PATCH /proposals/:id/status` route handler

**Story:** PROP-002 — View and edit proposal header data
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/proposals.ts`, register `PATCH /proposals/:id/status`. Define an ajv body schema: `{ type: 'object', required: ['status'], additionalProperties: false, properties: { status: { type: 'string', enum: ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'] } } }`. In the handler: verify ownership (load proposal, return 404 if not found, 403 if not owner). Execute `db.proposal.update({ where: { id }, data: { status: body.status } })`. Return 200 with the updated `ProposalDTO`. Unlike `PATCH /proposals/:id`, this endpoint has no read-only guard — it is the only way to change status in either direction, including reverting to `DRAFT` to re-enable editing.

#### Done when
`PATCH /proposals/:id/status` with `{ "status": "SENT" }` sets the proposal to `SENT` and returns 200; `{ "status": "DRAFT" }` on a `SENT` proposal reverts it back; an invalid status value (e.g. `"CLOSED"`) returns 400; unauthenticated and cross-user requests return 401/403.

#### Blocked by
None

---

## Story: PROP-003 — Add a service line to a proposal from the rate card

### PROP-003-T1 — Define `ProposalLineDTO` and `AddLineDTO` in `@repo/types`

**Story:** PROP-003 — Add a service line to a proposal from the rate card
**Type:** Shared Types
**Status:** Ready

#### What to implement
In `libs/types/src/proposals.ts`, add and export: `ProposalLineDTO { id: string; proposalId: string; serviceItemId: string | null; name: string; basePrice: string; overridePrice: string | null; quantity: number; }` — `basePrice` and `overridePrice` are strings to avoid floating-point precision loss. Also export `AddLineDTO { serviceItemId: string; quantity: number; }` and `UpdateLineDTO { overridePrice: number | null; }`. Update `libs/types/src/index.ts` to re-export these. Run `npx nx build types`.

#### Done when
`ProposalLineDTO`, `AddLineDTO`, `UpdateLineDTO` are importable from `@repo/types` in both apps without TypeScript errors.

#### Blocked by
None

---

### PROP-003-T2 — Implement `POST /proposals/:id/lines` route handler with snapshot copy

**Story:** PROP-003 — Add a service line to a proposal from the rate card
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/proposals.ts`, register `POST /proposals/:id/lines` with an ajv body schema: `{ required: ['serviceItemId', 'quantity'], properties: { serviceItemId: { type: 'string' }, quantity: { type: 'integer', minimum: 1 } } }`. In the handler: verify proposal ownership (404/403). Load `db.serviceItem.findUnique({ where: { id: body.serviceItemId } })` — return 404 if not found, 403 if `serviceItem.userId !== user.id`, 400 if `serviceItem.active === false`. Create `db.proposalLine.create({ data: { proposalId: params.id, serviceItemId: body.serviceItemId, name: serviceItem.name, basePrice: serviceItem.basePrice, overridePrice: null, quantity: body.quantity } })`. This snapshot copy (reading name/basePrice at insertion time) is the ADR-005 invariant. Return HTTP 201 with `ProposalLineDTO`.

#### Done when
`POST /proposals/:id/lines` returns 201 with `name` and `basePrice` matching the service item's values at the time of insertion; a subsequent `PATCH /rate-card/:serviceItemId` with a new price does not change the `ProposalLine.basePrice` — verified in the database directly.

#### Blocked by
None

---

### PROP-003-T3 — Build service line selector UI component

**Story:** PROP-003 — Add a service line to a proposal from the rate card
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/src/components/proposals/AddLineForm.tsx` as a `'use client'` component. Fetch active service items from the Fastify API using `listServiceItems()` filtered to `active: true` (or let the server filter, using a query param if added later — for now filter client-side). Render a `<select>` dropdown showing only active service items with name and base price as the label. Include a `quantity` number input (defaulting to 1, minimum 1). On submit, call `addLine(proposalId, { serviceItemId, quantity })` from `proposals-api.ts`. On success, invoke an `onLineAdded(newLine: ProposalLineDTO)` callback to update the parent proposal's line list. Show inline error if the service item is inactive or the API returns 400.

#### Done when
The service selector only shows active service items; selecting one and clicking "Add" appends the new line to the proposal's line list immediately without a page reload; inactive services are absent from the dropdown.

#### Blocked by
None

---

## Story: PROP-004 — Override price on a proposal line item

### PROP-004-T1 — Implement `PATCH /proposals/:proposalId/lines/:lineId` route handler

**Story:** PROP-004 — Override price on a proposal line item
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/proposals.ts`, register `PATCH /proposals/:proposalId/lines/:lineId`. Define an ajv body schema: `{ required: ['overridePrice'], properties: { overridePrice: { anyOf: [{ type: 'number', minimum: 0 }, { type: 'null' }] } } }`. In the handler: verify proposal ownership (load proposal, check `proposal.userId === user.id`). Load the `ProposalLine` to verify it belongs to the given proposal. Execute `db.proposalLine.update({ where: { id: lineId }, data: { overridePrice: body.overridePrice !== null ? new Prisma.Decimal(body.overridePrice) : null } })`. Return 200 with updated `ProposalLineDTO` (with `overridePrice` serialised as string or null).

#### Done when
`PATCH` with `{ "overridePrice": 120 }` returns the updated line with `overridePrice: "120"`; `PATCH` with `{ "overridePrice": null }` returns `overridePrice: null`; a request by a different user returns 403; a negative value returns 400.

#### Blocked by
None

---

### PROP-004-T2 — Display effective price and proposal total in the UI

**Story:** PROP-004 — Override price on a proposal line item
**Type:** Frontend
**Status:** Ready

#### What to implement
In the proposal lines display component (to be created in PROP-005-T2 / the edit page), add a computed "Effective Price" column showing `overridePrice ?? basePrice` per line, and a "Total" row at the bottom showing `SUM(effectivePrice * quantity)` across all lines. When a user edits a line's `overridePrice` via an inline input and saves, call `updateLineOverride(proposalId, lineId, { overridePrice })` from `proposals-api.ts`, then update the line in local state and recalculate the total. Use JavaScript `parseFloat` on the string `basePrice`/`overridePrice` from `ProposalLineDTO` for the calculation, then format back to currency string using `Intl.NumberFormat`.

#### Done when
Setting an `overridePrice` on a line shows the new effective price in the row and recalculates the grand total immediately in the UI without a page reload; sending `null` reverts the effective price to `basePrice`.

#### Blocked by
None

---

## Story: PROP-005 — Remove a line item from a proposal

### PROP-005-T1 — Implement `DELETE /proposals/:proposalId/lines/:lineId` route handler

**Story:** PROP-005 — Remove a line item from a proposal
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/proposals.ts`, register `DELETE /proposals/:proposalId/lines/:lineId`. In the handler: verify proposal ownership. Load the `ProposalLine` — return 404 if not found or if `proposalLine.proposalId !== params.proposalId`. Execute `db.proposalLine.delete({ where: { id: lineId } })`. Return HTTP 200 with the deleted line's `id` (or HTTP 204 with no body — choose 200 for consistency with other mutation responses). Per ADR-005, this is a hard delete; no soft-delete needed since the snapshot is already the historical record.

#### Done when
`DELETE /proposals/:proposalId/lines/:lineId` removes the row from the database (confirmed via Prisma studio), returns 200, and a second call to the same endpoint returns 404.

#### Blocked by
None

---

### PROP-005-T2 — Build proposal lines list with remove action in the edit page

**Story:** PROP-005 — Remove a line item from a proposal
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/src/components/proposals/ProposalLinesTable.tsx` as a `'use client'` component accepting `proposalId: string` and `initialLines: ProposalLineDTO[]`. Render a table with columns: Service Name, Quantity, Base Price, Override Price (editable inline input), Effective Price (computed), and a "Remove" action button. The "Remove" button calls `removeLineItem(proposalId, lineId)` from `proposals-api.ts` and removes the line from local state on success. The override price input calls `updateLineOverride` on blur. The table footer shows the computed grand total. Integrate `ProposalLinesTable` into `apps/web/app/(protected)/proposals/[id]/edit/page.tsx` alongside the header form and `AddLineForm`.

#### Done when
Clicking "Remove" on a line deletes it from the table and updates the grand total immediately without a page reload; the line is absent after a manual page refresh confirming the delete persisted.

#### Blocked by
None

---

## Story: PROP-006 — Live proposal preview

### PROP-006-T1 — Implement `GET /proposals/:id/full` API endpoint returning proposal with lines

**Story:** PROP-006 — Live proposal preview
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/proposals.ts`, register `GET /proposals/:id/full`. This endpoint returns the complete proposal including all lines, formatted for rendering. Define a response schema including all `ProposalDTO` fields plus `lines: ProposalLineDTO[]` and `total: string` (the computed sum). In the handler: verify ownership, then call `db.proposal.findUnique({ where: { id }, include: { lines: true } })`. Compute `total = lines.reduce((sum, l) => sum + (l.overridePrice ?? l.basePrice) * l.quantity, Decimal(0))`. Serialise all `Decimal` fields to strings. Export a `ProposalWithLinesDTO` type (add to `@repo/types`) containing `ProposalDTO & { lines: ProposalLineDTO[]; total: string }`.

#### Done when
`GET /proposals/:id/full` returns a JSON object with all proposal header fields, a `lines` array, and a `total` string equal to the sum of effective prices times quantities — verified by comparing the total to a manual calculation.

#### Blocked by
None

---

### PROP-006-T2 — Create shared HTML/CSS proposal template component

**Story:** PROP-006 — Live proposal preview
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/src/components/proposals/ProposalTemplate.tsx` as a pure presentational React component (no state, no hooks) accepting `proposal: ProposalWithLinesDTO` as a prop. Render all required sections: a company logo `<img src="/logo.png" alt="Company logo" />` loaded from the Next.js public directory (`apps/web/public/logo.png` — committed to the repo, one file for all proposals), company details (hardcoded for MVP), client name and proposal date, project description, an itemised `<table>` with columns Name / Quantity / Unit Price / Line Total, a grand total row, and a payment terms section defaulting to "Payment due within 14 days of invoice date". Use inline styles or a self-contained CSS stylesheet in `apps/web/src/styles/proposal-template.css` so the template is fully portable (Puppeteer does not load external stylesheets by default). This component is the single source of truth for both preview and PDF rendering.

#### Done when
`<ProposalTemplate>` renders without errors in a Next.js page, all required sections are present in the HTML output, and the grand total displayed matches `proposal.total`.

#### Blocked by
None — decision: company logo is `apps/web/public/logo.png` (static file committed to repo). Use `<img src="/logo.png" alt="Company logo" />` — no upload UI needed.

---

### PROP-006-T3 — Build proposal preview page at `/proposals/:id/preview`

**Story:** PROP-006 — Live proposal preview
**Type:** Frontend
**Status:** Ready

#### What to implement
Create `apps/web/app/(protected)/proposals/[id]/preview/page.tsx` as a server component. Fetch the full proposal via `apiFetch('/proposals/' + id + '/full')`. Render `<ProposalTemplate proposal={data} />`. The page is protected by the `(protected)` route group's `clerkMiddleware`; additionally, the `apiFetch` call will return 403 if the current user does not own the proposal — handle this by rendering an error page. Add a client-side "Export PDF" button on the preview page that calls `POST /proposals/:id/export` (wired up in PROP-007-T3) and triggers a file download. Add an "Edit" link back to the edit page.

#### Done when
Navigating to `/proposals/:id/preview` renders all required sections (company details, client name, itemised table, total, payment terms) populated with the proposal's real data; accessing the preview for another user's proposal renders an error page rather than the proposal.

#### Blocked by
None

---

## Story: PROP-007 — Export proposal to PDF

### PROP-007-T1 — Implement Puppeteer browser pool singleton in `apps/api`

**Story:** PROP-007 — Export proposal to PDF
**Type:** Backend
**Status:** Ready

#### What to implement
Create `apps/api/src/lib/browser.ts` exporting `getBrowser(): Promise<Browser>` using a module-level singleton pattern: on first call, launch Chromium via `puppeteer.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined, args: ['--no-sandbox', '--disable-setuid-sandbox'], headless: true })` and cache the `Browser` instance. Subsequent calls return the cached instance. Add a `closeBrowser()` function for graceful shutdown. Call `closeBrowser()` in the Fastify `onClose` hook in `main.ts`. This prevents launching a new Chromium process per PDF request and satisfies the 5-second generation criterion from ADR-004.

#### Done when
Calling `getBrowser()` twice returns the same `Browser` instance (verified by comparing `browser.process().pid`), and the Fastify server shuts down cleanly without leaving orphaned Chromium processes.

#### Blocked by
None

---

### PROP-007-T2 — Implement `POST /proposals/:id/export` PDF generation route

**Story:** PROP-007 — Export proposal to PDF
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/proposals.ts`, register `POST /proposals/:id/export`. In the handler: verify ownership, fetch the full proposal with lines (reuse the logic from PROP-006-T1). Render the proposal data to an HTML string by using a lightweight server-side HTML template in `apps/api/src/lib/proposal-html.ts` (a template-literal function that outputs the same structure as `ProposalTemplate.tsx` — see Technical Notes for PROP-006/007 on the shared-template constraint). Call `getBrowser()`, open a new page, call `page.setContent(html, { waitUntil: 'networkidle0' })`, call `page.pdf({ format: 'A4', printBackground: true, margin: { top: '20mm', bottom: '20mm', left: '15mm', right: '15mm' } })` to get a `Buffer`. Close the page (not the browser). Set response headers `Content-Type: application/pdf` and `Content-Disposition: attachment; filename="proposal-<clientName>-<date>.pdf"`. Stream the buffer as the response body.

#### Done when
`POST /proposals/:id/export` returns a valid PDF binary (Content-Type: application/pdf) that contains all required sections, generates in under 5 seconds for a proposal with 20 line items — measured with `time curl -X POST ...`.

#### Blocked by
None — decision: logo loaded from `apps/web/public/logo.png`. In `proposal-html.ts`, embed the logo as a base64 data URI or reference it via the Next.js dev server URL so Puppeteer can resolve it without a network dependency.

---

### PROP-007-T3 — Wire "Export PDF" button in the frontend

**Story:** PROP-007 — Export proposal to PDF
**Type:** Frontend
**Status:** Ready

#### What to implement
In `apps/web/app/(protected)/proposals/[id]/preview/page.tsx`, add an `<ExportPdfButton proposalId={id} clientName={proposal.clientName} date={proposal.date} />` client component. Create `apps/web/src/components/proposals/ExportPdfButton.tsx` as a `'use client'` component. On click: call `fetch(apiUrl + '/proposals/' + proposalId + '/export', { method: 'POST', headers: { Authorization: 'Bearer ' + token } })`, get the response as a `Blob`, create an object URL, create an `<a>` element with `download="proposal-<clientName>-<date>.pdf"`, programmatically click it, then revoke the URL. Show a loading spinner while the request is in progress. Show a user-visible error message if the API returns non-200.

#### Done when
Clicking "Export PDF" on the preview page downloads a file named `proposal-<clientName>-<date>.pdf` to the user's browser downloads folder, the file opens correctly as a PDF, and a spinner is visible during generation.

#### Blocked by
None

---

## Story: PROP-008 — Delete a proposal

### PROP-008-T1 — Implement `DELETE /proposals/:id` route handler

**Story:** PROP-008 — Delete a proposal
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/proposals.ts`, register `DELETE /proposals/:id`. In the handler: call `getOrCreateUser`, load `db.proposal.findUnique({ where: { id } })`, return 404 if not found, return 403 if `proposal.userId !== user.id`. Execute `db.proposal.delete({ where: { id } })` — Prisma cascades the delete to all associated `ProposalLine` rows because `onDelete: Cascade` is set on the FK in the schema (INFRA-004-T1). Return HTTP 200 with `{ "deleted": true, "id": params.id }` or HTTP 204 with no body. Ensure the cascade is working by checking that `ProposalLine` rows are removed in the same database transaction.

#### Done when
`DELETE /proposals/:id` removes the proposal and all its `ProposalLine` rows from the database in a single operation; a second DELETE call to the same ID returns 404; a different user's JWT returns 403.

#### Blocked by
None

---

### PROP-008-T2 — Add delete action to proposal edit page with confirmation prompt

**Story:** PROP-008 — Delete a proposal
**Type:** Frontend
**Status:** Ready

#### What to implement
Add a "Delete proposal" button to `apps/web/app/(protected)/proposals/[id]/edit/page.tsx` (or its client component). On click, show `window.confirm('Are you sure you want to delete this proposal? This cannot be undone.')`. On confirmation, call `deleteProposal(id)` from `proposals-api.ts` (add this function: `DELETE /proposals/:id`). On success, call `router.push('/proposals')` to navigate to the history list. If the API returns an error, show an inline error message.

#### Done when
Clicking "Delete proposal" shows a confirmation dialog; confirming navigates to `/proposals` and the deleted proposal no longer appears in the list; cancelling leaves the user on the edit page with no changes.

#### Blocked by
None

---

## Story: PROP-009 — Duplicate an existing proposal

### PROP-009-T1 — Implement `POST /proposals/:id/duplicate` route handler

**Story:** PROP-009 — Duplicate an existing proposal
**Type:** Backend
**Status:** Ready

#### What to implement
In `apps/api/src/routes/proposals.ts`, register `POST /proposals/:id/duplicate`. In the handler: verify ownership of the source proposal. Fetch the source proposal with all lines: `db.proposal.findUnique({ where: { id }, include: { lines: true } })`. In a single Prisma transaction (`db.$transaction`), create a new `Proposal` copying `clientName`, `description`, setting `status: 'DRAFT'` and `date: new Date()` (today's date, per ADR note in PROP-009). Then bulk-insert all `ProposalLine` rows from the source, copying `serviceItemId`, `name`, `basePrice`, `overridePrice`, `quantity` verbatim — do NOT re-read from the rate card. Return HTTP 201 with the new `ProposalDTO`.

#### Done when
`POST /proposals/:id/duplicate` returns a new proposal with `status: "DRAFT"` and today's date; querying `GET /proposals/:newId/full` returns lines with the same `name`, `basePrice`, and `overridePrice` as the source; modifying the source proposal's rate card item does not affect the duplicate's line prices.

#### Blocked by
None

---

### PROP-009-T2 — Add duplicate action to proposal history list

**Story:** PROP-009 — Duplicate an existing proposal
**Type:** Frontend
**Status:** Ready

#### What to implement
Add a `duplicateProposal(id: string): Promise<ProposalDTO>` function to `apps/web/src/lib/proposals-api.ts` calling `POST /proposals/:id/duplicate`. In the proposal history list (built in HIST-002-T2), wire up the "Duplicate" button per row: on click, call `duplicateProposal(id)`, then navigate to `/proposals/${newProposal.id}/edit` using `router.push`. Show a brief loading state on the button while the request is in progress to prevent double-clicks. If the API returns an error, display it inline in the row.

#### Done when
Clicking "Duplicate" on a proposal row navigates to the edit page of the newly created proposal, which contains all the same line items as the source proposal; a full page refresh confirms the duplicate persists.

#### Blocked by
None

---

## Cross-story: Proposal API integration tests

### PROP-ALL-T1 — Write integration tests for proposal CRUD routes

**Story:** PROP-001, PROP-002, PROP-008 — Proposal header CRUD
**Type:** Test
**Status:** Ready

#### What to implement
Create `apps/api/src/routes/proposals.test.ts`. Using Fastify `inject` with a mocked Clerk `verifyToken`, write test cases: (1) `POST /proposals` with valid payload returns 201 with `status: "DRAFT"`; (2) `POST /proposals` with blank `clientName` returns 400; (3) `GET /proposals/:id` returns 404 for unknown ID; (4) `GET /proposals/:id` returns 403 for another user's proposal; (5) `PATCH /proposals/:id` with `{ "status": "SENT" }` returns 400 (`additionalProperties: false`); (6) `DELETE /proposals/:id` cascades and deletes associated lines; (7) unauthenticated requests to all endpoints return 401.

#### Done when
`npx nx test api` runs all seven test cases and passes with zero failures.

#### Blocked by
None

---

### PROP-ALL-T2 — Write integration tests for proposal line routes

**Story:** PROP-003, PROP-004, PROP-005 — Proposal line management
**Type:** Test
**Status:** Ready

#### What to implement
In `apps/api/src/routes/proposals.test.ts` (or `proposals-lines.test.ts`), write test cases: (1) `POST /proposals/:id/lines` copies `name` and `basePrice` from the service item at insertion time; (2) adding a line from an inactive service returns 400; (3) adding a line from another user's service returns 403; (4) `PATCH /proposals/:id/lines/:lineId` with `overridePrice: null` sets `overridePrice` to null; (5) `PATCH` with negative `overridePrice` returns 400; (6) `DELETE /proposals/:id/lines/:lineId` removes the row and returns 200; (7) verify snapshot invariant: updating service item `basePrice` after line insertion does not change `ProposalLine.basePrice`.

#### Done when
All seven line-management test cases pass with `npx nx test api`, including the snapshot invariant assertion.

#### Blocked by
None

---

### PROP-007-T4 — Write integration test for PDF export endpoint

**Story:** PROP-007 — Export proposal to PDF
**Type:** Test
**Status:** Ready

#### What to implement
Add a test in `apps/api/src/routes/proposals.test.ts` for `POST /proposals/:id/export`. The test should: set up a proposal with at least 3 lines, call the export endpoint with a valid JWT, assert the response `Content-Type` is `application/pdf`, assert the response body is a non-empty buffer. Use a real Puppeteer/Chromium instance (not mocked) in this test — mark it with a jest `timeout` of 15 seconds to accommodate browser startup. Skip this test in environments where `PUPPETEER_EXECUTABLE_PATH` is not set (use `test.skipIf`).

#### Done when
The PDF export integration test passes in the local development environment (with Chromium installed), the response is a non-empty PDF buffer, and the test is skipped gracefully in environments without Chromium.

#### Blocked by
None

---

*Generated by Task Writer Agent.*
