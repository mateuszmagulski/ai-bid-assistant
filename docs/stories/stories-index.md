# Stories Index — AI Bid Assistant MVP

**Date:** 2026-06-01
**Status:** Draft
**Source PDRs:** PDR-001 — AI Bid Assistant MVP
**ADRs consulted:** ADR-001, ADR-002, ADR-003, ADR-004, ADR-005
**Total stories:** 22

> Complete index of all implementation-ready user stories for the AI Bid Assistant MVP. Stories are grouped by epic and ordered by recommended delivery sequence. Each story is completable by a single developer in 1–3 days. Infrastructure stories must be delivered first; Rate Card stories must precede Proposal stories; History stories depend on Proposal stories being complete.

---

## Delivery Order Summary

```
INFRA (prerequisite for everything)
  └─ RATE (prerequisite for PROP)
       └─ PROP (prerequisite for HIST)
            └─ HIST
```

---

## Epic: Infrastructure
**File:** [stories-epic-1-infra.md](stories-epic-1-infra.md)

| Story ID   | Title                                                     | Story Points | Depends On         | Status      |
|------------|-----------------------------------------------------------|--------------|--------------------|-------------|
| INFRA-001  | Scaffold Nx monorepo with web and api apps                | 3            | —                  | Done        |
| INFRA-002  | Bootstrap Fastify API service with health endpoint        | 2            | INFRA-001          | Done        |
| INFRA-003  | Integrate Clerk JWT middleware into Fastify               | 2            | INFRA-002          | Done        |
| INFRA-004  | Define Prisma schema and run initial migration            | 3            | INFRA-002          | Done        |
| INFRA-005  | Dockerise Fastify API with Chromium for Railway           | 3            | INFRA-002          | —           |
| INFRA-006  | Configure Next.js frontend with Clerk session middleware  | 2            | INFRA-001          | Done        |

**Epic subtotal: 15 points / 6 stories**

---

## Epic: Rate Card
**File:** [stories-epic-2-rate-card.md](stories-epic-2-rate-card.md)

| Story ID  | Title                                          | Story Points | Depends On                             | Status |
|-----------|------------------------------------------------|--------------|----------------------------------------|--------|
| RATE-001  | List all rate card service items               | 2            | INFRA-003, INFRA-004, INFRA-006        | Done        |
| RATE-002  | Create a new rate card service item            | 2            | RATE-001                               | Done   |
| RATE-003  | Edit an existing rate card service item        | 2            | RATE-001                               | Done   |
| RATE-004  | Deactivate (soft-delete) a rate card item      | 2            | RATE-001                               | Done        |
| RATE-005  | Rate card management UI page                   | 3            | RATE-001, RATE-002, RATE-003, RATE-004 | Done        |

**Epic subtotal: 11 points / 5 stories**

---

## Epic: Proposals
**File:** [stories-epic-3-proposals.md](stories-epic-3-proposals.md)

| Story ID  | Title                                              | Story Points | Depends On                                | Status |
|-----------|----------------------------------------------------|--------------|-------------------------------------------|--------|
| PROP-001  | Create a new proposal (header data)                | 2            | INFRA-003, INFRA-004, INFRA-006           | Done        |
| PROP-002  | View and edit proposal header data                 | 2            | PROP-001                                  | Done        |
| PROP-003  | Add a service line to a proposal from the rate card| 3            | PROP-001, RATE-001                        | Done        |
| PROP-004  | Override price on a proposal line item             | 2            | PROP-003                                  | Done        |
| PROP-005  | Remove a line item from a proposal                 | 1            | PROP-003                                  | Done        |
| PROP-006  | Live proposal preview                              | 3            | PROP-001, PROP-003, PROP-004              | Done        |
| PROP-007  | Export proposal to PDF                             | 5            | INFRA-005, PROP-006                       | In Progress |
| PROP-008  | Delete a proposal                                  | 1            | PROP-001                                  | Done        |
| PROP-009  | Duplicate an existing proposal                     | 3            | PROP-001, PROP-003                        | Done        |

**Epic subtotal: 22 points / 9 stories**

---

## Epic: History
**File:** [stories-epic-4-history.md](stories-epic-4-history.md)

| Story ID  | Title                          | Story Points | Depends On                          | Status |
|-----------|--------------------------------|--------------|-------------------------------------|--------|
| HIST-001  | Proposal history API endpoint  | 2            | INFRA-003, INFRA-004, PROP-001      | Done        |
| HIST-002  | Proposal history UI page       | 3            | HIST-001, PROP-008, PROP-009        | Done        |

**Epic subtotal: 5 points / 2 stories**

---

## Grand Total

| Epic           | Stories | Points |
|----------------|---------|--------|
| Infrastructure | 6       | 15     |
| Rate Card      | 5       | 11     |
| Proposals      | 9       | 22     |
| History        | 2       | 5      |
| **Total**      | **22**  | **53** |
| **Done**       | **20**  | **45** |
| **Remaining**  | **2**   | **8**  |

---

## Open Questions (from PDR-001) — Blockers Tracker

| # | Question | Affects Stories | Due |
|---|----------|-----------------|-----|
| 1 | Should the PDF include a company logo and brand colours? | PROP-006, PROP-007 | Before PDF export sprint |
| 2 | Which currencies are supported (PLN only, or EUR/GBP too)? | INFRA-004, RATE-001, RATE-002 | Before rate card data model is finalised |
| 3 | What proposal statuses are required? | PROP-001, HIST-001, HIST-002 | Before history list sprint |

---

## Story Point Scale Reference

| Points | Meaning                                                  |
|--------|----------------------------------------------------------|
| 1      | Trivial — under half a day, low uncertainty              |
| 2      | Small — roughly half to one day, well-understood         |
| 3      | Medium — one to two days, some unknowns                  |
| 5      | Large — two to three days, meaningful complexity         |
| 8      | Extra-large — consider splitting before starting sprint  |

---

*Generated by Story Writer Agent.*
