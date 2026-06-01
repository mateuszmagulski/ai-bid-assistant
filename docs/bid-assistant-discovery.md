# Bid Assistant — Discovery Session
**Format:** Stakeholder (SH) / Product Owner (PO) conversation
**Date:** June 2026
**Goal:** Define MVP scope

---

## Session 1 — Kick-off

**SH:** I have a problem that costs me several hours every week. I write proposals for clients — mostly SaaS and agency work. Every proposal means copying the previous one, making manual changes, then double-checking that the prices are correct. I want a tool that speeds this up.

**PO:** Let's start with specifics. How many proposals per month?

**SH:** Around 8–12 on average. Sometimes a spike to 20 when onboarding a new client.

**PO:** Walk me through the current flow — from client brief to sent proposal.

**SH:** The client sends an email or fills out a form. I open an old Word document, update the data, rewrite the scope, add pricing from Excel. Then export to PDF and send. About 2 hours per proposal.

**PO:** What causes errors most often?

**SH:** An old price stays from a previous proposal. Or the wrong scope — I paste something that doesn't fit the new project. Once I sent a proposal with the previous client's name in it.

**PO:** What does a mistake like that cost you?

**SH:** Depends. Once a client noticed the price was from 2023. He walked. Big contract.

---

## Session 2 — Product scope

**PO:** Based on the kick-off I see three areas: proposal templates, rate card management, proposal history. Which is most important?

**SH:** Templates. I want one master structure that I just fill in — no more copying Word documents.

**PO:** What does the ideal version of "filling in" look like?

**SH:** I enter: client name, project scope, deadline, line items from the rate card. The app assembles a finished document. I review it and export to PDF.

**PO:** Is the project scope free text, or do you want predefined services to choose from?

**SH:** Predefined would be better. I have around 10–15 typical services that I combine differently for each proposal.

**PO:** That means a rate card — a list of services with prices that you compose proposals from. Are prices fixed or negotiated per client?

**SH:** Base prices are fixed. But I often give a discount or change the hourly rate. I want to be able to override that per proposal.

**PO:** Understood. Rate card as a base with per-line override at the proposal level. Now — PDF export. Is that a must-have for MVP?

**SH:** Yes. Without a PDF I can't send it.

**PO:** OK. Minimum MVP scope: new proposal form, service selection from rate card, preview with editing, PDF export.

---

## Session 3 — Stack and constraints

**PO:** I need to establish technical constraints. Do proposals contain sensitive data?

**SH:** Names, companies, client budgets. Yes.

**PO:** Is the app just for you, or do you plan to have more users?

**SH:** Just me for now. But maybe in 6 months a small team — 2 or 3 people.

**PO:** We'll add auth from the start so we don't have to refactor later. Single user in MVP, multi-user as the next step. Deployment — self-hosted or cloud?

**SH:** I want browser access, nothing installed locally.

**PO:** Cloud then. Vercel for the frontend, Railway for the backend and database. Standard setup, cheap to start.

---

## Session 4 — MVP scope

**PO:** Summarising the MVP scope. Please confirm each item.

| Feature | Priority | In MVP? |
|---|---|---|
| New proposal form | Must-have | Yes |
| Rate card — service list with prices | Must-have | Yes |
| Service selection + price override per proposal | Must-have | Yes |
| Proposal preview (live) | Must-have | Yes |
| PDF export | Must-have | Yes |
| Proposal history (read-only list) | Should-have | Yes |
| Duplicate existing proposal | Should-have | Yes |
| Rate card management (CRUD) | Should-have | Yes |
| Multi-user / team | Nice-to-have | No |
| Electronic signature | Nice-to-have | No |
| Send email from within the app | Nice-to-have | No |

**SH:** Duplicating a previous proposal — that's important. That's exactly what I do manually in Word today.

**PO:** Agreed, keeping it in MVP. Anything to cut so we don't overrun?

**SH:** Rate card editing can wait. I'll enter services once at the start — hardcoded is fine for now.

**PO:** Better to build simple CRUD upfront than migrate data later. Keeping it, but implementing it last in the sprint.

---

## Session 5 — Tech stack decision

**PO:** I'm proposing a stack built for both portfolio value and real production use:

**Frontend:** Next.js 14, TypeScript, Tailwind CSS, shadcn/ui
**Backend:** Fastify (Node.js), TypeScript
**Database:** PostgreSQL + Prisma ORM
**PDF generation:** Puppeteer (server-side) or react-pdf
**Auth:** Clerk
**Deploy:** Vercel (frontend) + Railway (backend + DB)

**SH:** Why Fastify instead of Express?

**PO:** Fastify is faster, has better out-of-the-box TypeScript support, and feels more modern. It reads well in a portfolio — it shows familiarity with something beyond the default choice.

**SH:** Why not a monorepo with Next.js API routes instead of a separate backend?

**PO:** We could. But a separate Fastify service gives better separation of concerns and shows stronger full-stack skills. We go with an Nx monorepo — two packages: web (Next.js) and api (Fastify). You already have hands-on experience with this setup from the Prezola project.

**SH:** True, that makes sense. Nx it is.

---

## Session 6 — User stories (MVP)

**PO:** Defining user stories for sprint 1.

**Epic: Proposals**

- As a user, I want to create a new proposal by filling in a form (client name, date, project description), so I have a starting point without copying anything.
- As a user, I want to select services from the rate card and attach them to a proposal, so I can build a quote quickly.
- As a user, I want to override the price of a single line item in a proposal, so I can offer a discount without changing the global rate card.
- As a user, I want to preview the proposal before exporting, so I can catch errors early.
- As a user, I want to export a proposal to PDF, so I can send it to the client.
- As a user, I want to duplicate an existing proposal as the base for a new one, so I don't start from scratch every time.

**Epic: Rate card**

- As a user, I want to add, edit, and delete services in the rate card, so I can keep it up to date.

**Epic: History**

- As a user, I want to see a list of my proposals (client, date, total, status), so I have a quick overview without opening each one.

**Acceptance criteria for PDF export:**
- PDF generates in under 5 seconds
- Document includes: company details, client details, itemised service table with prices, total, payment terms
- PDF looks professional — ready to send without further editing

---

## Open questions / blockers

1. **PDF template** — should the proposal include a company logo and brand colours? If yes, asset upload is needed before implementing the export.
2. **Currencies** — PLN only, or EUR/GBP for international clients as well?
3. **Proposal status** — which statuses: draft, sent, accepted, rejected? Needed before building the history list.
