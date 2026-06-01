# Session 001 — Backlog Open Questions

**Date:** 2026-06-01
**Linked to:** PDR-001 § 6 (Open Questions / Blockers)
**Purpose:** Resolve the three open questions that are currently blocking tasks with interim solutions.

---

## How to use this file

For each question below:
1. Read the context and options.
2. Write your decision in the **Decision** field.
3. Optionally add a note if the chosen option needs a caveat or a follow-up.

When all three are answered, the interim solutions in the backlog can be replaced with final implementations.

---

## Q1 — Company Logo and Brand Colours in the PDF

**Blocking tasks:** PROP-006-T2 (#40), PROP-007-T2 (#43)
**Current interim:** `<div id="logo-placeholder">` in `ProposalTemplate`

### Context

The PDF is the only artefact that leaves the app and lands in a client's inbox.
A logo and brand colours make it look like it came from the sender's company rather than a generic tool.
However, supporting logo upload requires an extra feature (file storage) before the PDF sprint can close.

### Options

**A — No logo for MVP; plain professional layout**
- Simplest path: no file storage, no upload UI.
- Proposal template uses typography and layout alone to look professional.
- Logo can be added in v1.1 as a standalone "Company Profile" feature.

**B — Static logo: user pastes a URL**
- User provides a publicly accessible image URL (e.g. from their website or Cloudinary).
- No file upload needed; no storage infrastructure.
- Fragile if the URL goes offline, but acceptable for MVP.

**C — Logo upload: store in object storage (e.g. Supabase Storage or S3)**
- Most complete; adds an asset-upload feature to the scope.
- Requires additional infrastructure and a new story before the PDF story is done.
- Recommended if the stakeholder considers the logo non-negotiable.

### Decision

> **C — Logo upload (static file in repo)**
> Logo stored as a static file in `apps/web/public/logo.png`. One file for all proposals; changed by the developer, no upload UI required. No external storage needed.

---

## Q2 — Currency Support

**Blocking tasks:** INFRA-004-T1 (#8), RATE-002-T1 (#17), RATE-005-T4 (#23)
**Current interim:** `currency String @default("PLN")` in Prisma; free-text `"PLN"` in the API

### Context

Currencies affect three layers:
- **Prisma schema** — `currency` field type (free-text string vs. enum)
- **Rate card API** — validation rule for the `currency` field
- **Rate card form** — plain `<input>` vs. `<select>` with allowed values

If only PLN is needed now but EUR/GBP are possible later, a free-text string is easier to extend without a migration. If only PLN is ever needed, the field can be removed entirely or hardcoded.

### Options

**A — PLN only, hardcoded; no currency field exposed**
- Simplest model: `currency` is an implementation detail, never shown in the UI.
- Zero migration risk; if multi-currency is ever needed, add the field then.

**B — Free-text string, default `"PLN"`, visible in UI**
- Keeps the door open for any currency without an enum migration.
- Input is a plain text `<input>`; no validation beyond non-empty.
- Risk: inconsistent entries (`pln`, `PLN`, `zł`).

**C — Enum (`PLN | EUR | GBP`), displayed as a `<select>`**
- Explicit and validated; safe to add values later via a migration.
- Slightly more work now; recommended if international invoicing is even a near-term possibility.

### Decision

> **A — PLN only, hardcoded**
> No `currency` field exposed in the UI. `currency` stays as an internal implementation detail (`@default("PLN")`). Multi-currency support deferred until there is a concrete need.

---

## Q3 — Proposal Statuses

**Blocking tasks:** PROP-001-T1 (#26), HIST-001-T1 (#46), HIST-002-T3 (#50)
**Current interim:** `DRAFT | SENT | ACCEPTED | REJECTED` with 4 badge colours

### Context

Statuses are used in:
- The `ProposalStatus` enum in `@repo/types` and the Prisma schema.
- The history list — badge colour per status.
- Business logic — e.g. should a `SENT` proposal be editable?

The four interim statuses cover the basic lifecycle. Two questions to resolve:
1. Are all four needed, or is a simpler set (`DRAFT | SENT | CLOSED`) sufficient?
2. Should a status transition enforce any business rules (e.g. can a `SENT` proposal be edited)?

### Options

**A — Simplified: `DRAFT | SENT`**
- Minimal: in-progress vs. sent out.
- All archived/closed proposals are just `SENT`; no Accepted/Rejected distinction.
- Easiest to implement; fine if the stakeholder doesn't track win/loss rates.

**B — Standard: `DRAFT | SENT | ACCEPTED | REJECTED`**
- Mirrors the current interim solution.
- Allows basic win/loss tracking in the history list.
- No transition enforcement in MVP; user can set any status manually.

**C — Extended: `DRAFT | SENT | ACCEPTED | REJECTED | EXPIRED`**
- Adds `EXPIRED` for proposals that aged out without a response.
- More realistic for a freelancer who sends proposals and waits weeks.

### Transition enforcement sub-question

Should editing a non-`DRAFT` proposal be blocked in MVP?

- **Yes — lock on `SENT`/`ACCEPTED`/`REJECTED`:** prevents accidental edits after sending; adds a UI unlock flow.
- **No — always editable:** simpler; user is trusted to know what they're doing.

### Decision

> **C — `DRAFT | SENT | ACCEPTED | REJECTED | EXPIRED`**
> Transition enforcement: **Yes** — proposals with status other than `DRAFT` are read-only. User must explicitly revert to `DRAFT` to edit.

---

## Summary (fill in after answering above)

| # | Question | Decision | Notes |
|---|----------|----------|-------|
| 1 | Company logo in PDF | C — static file in `apps/web/public/logo.png` | No upload UI; one logo for all proposals |
| 2 | Currency support | A — PLN hardcoded | No currency field in UI; deferred |
| 3 | Proposal statuses | C — DRAFT/SENT/ACCEPTED/REJECTED/EXPIRED | Non-DRAFT proposals are read-only |

---

*After decisions are recorded here, update PDR-001 § 6, the relevant task files, and replace interim solutions in the backlog.*
