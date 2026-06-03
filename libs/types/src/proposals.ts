// ─── Proposal DTOs ───────────────────────────────────────────────────────────

/**
 * All possible lifecycle states of a proposal.
 * Non-DRAFT proposals are read-only; use PATCH /proposals/:id/status
 * to transition between states (including reverting to DRAFT).
 */
export type ProposalStatus = 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED';

/**
 * Represents a proposal header as returned by the API.
 * Line items are not included — use ProposalWithLinesDTO for the full view.
 * date and createdAt are ISO-8601 strings (serialised from Date/DateTime).
 */
export interface ProposalDTO {
  id: string;
  clientName: string;
  date: string;
  description: string | null;
  status: ProposalStatus;
  createdAt: string;
}

/** Payload for creating a new proposal. Status is always set to DRAFT server-side. */
export interface CreateProposalDTO {
  clientName: string;
  date: string;
  description?: string;
}

/** Payload for patching an existing proposal header. All fields are optional. */
export interface UpdateProposalDTO {
  clientName?: string;
  date?: string;
  description?: string | null;
}

// ─── Proposal Line DTOs ───────────────────────────────────────────────────────

/**
 * Represents a single line item within a proposal as returned by the API.
 * basePrice and overridePrice are strings to avoid floating-point precision loss.
 */
export interface ProposalLineDTO {
  id: string;
  proposalId: string;
  serviceItemId: string | null;
  name: string;
  basePrice: string;
  overridePrice: string | null;
  quantity: number;
}

/** Payload for adding a new line item to a proposal (snapshot from rate card). */
export interface AddLineDTO {
  serviceItemId: string;
  quantity: number;
}

/** Payload for patching an existing line item — sets or clears the override price. */
export interface UpdateLineDTO {
  overridePrice: number | null;
}

// ─── Proposal with Lines ──────────────────────────────────────────────────────

/**
 * Full proposal view including all line items and computed grand total.
 * Returned by GET /proposals/:id/full.
 * total is the sum of (overridePrice ?? basePrice) * quantity across all lines,
 * serialised as a string to avoid floating-point precision loss.
 */
export interface ProposalWithLinesDTO extends ProposalDTO {
  lines: ProposalLineDTO[];
  total: string;
}

// ─── Proposal Summary ────────────────────────────────────────────────────────

/**
 * Lightweight summary of a proposal returned by GET /proposals (history list).
 * total is the computed grand total serialised as a string to avoid
 * floating-point precision loss when serialising the Prisma Decimal aggregate.
 */
export interface ProposalSummaryDTO {
  id: string;
  clientName: string;
  date: string;
  status: ProposalStatus;
  total: string;
}
