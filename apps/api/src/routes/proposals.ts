import fp from 'fastify-plugin';
import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import type { ProposalDTO, ProposalLineDTO, ProposalSummaryDTO, ProposalWithLinesDTO } from '@repo/types';
import { getOrCreateUser } from '../lib/get-or-create-user.js';
import { db } from '../db.js';
import { getBrowser } from '../lib/browser.js';
import { renderProposalHtml } from '../lib/proposal-html.js';

// ---------------------------------------------------------------------------
// JSON Schema — ProposalDTO (used for response serialisation)
// additionalProperties: false ensures internal fields (userId, etc.)
// are never leaked to the client.
// ---------------------------------------------------------------------------
const proposalSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'clientName', 'date', 'description', 'status', 'createdAt'],
  properties: {
    id: { type: 'string' },
    clientName: { type: 'string' },
    date: { type: 'string' },
    description: { type: ['string', 'null'] },
    status: { type: 'string' },
    createdAt: { type: 'string' },
  },
} as const;

// ---------------------------------------------------------------------------
// JSON Schema — POST /proposals request body
// Per PROP-001-T2: userId and status are NEVER read from the request body.
// ---------------------------------------------------------------------------
const createProposalBodySchema = {
  type: 'object',
  required: ['clientName', 'date'],
  additionalProperties: false,
  properties: {
    clientName: { type: 'string', minLength: 1 },
    date: { type: 'string', format: 'date' },
    description: { type: 'string' },
  },
} as const;

// ---------------------------------------------------------------------------
// JSON Schema — PATCH /proposals/:id request body
// Per PROP-002-T1: all fields optional, minProperties: 1 rejects empty bodies.
// status and userId are excluded via additionalProperties: false.
// ---------------------------------------------------------------------------
const updateProposalBodySchema = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: {
    clientName: { type: 'string', minLength: 1 },
    date: { type: 'string', format: 'date' },
    description: { type: ['string', 'null'] },
  },
} as const;

// ---------------------------------------------------------------------------
// JSON Schema — PATCH /proposals/:id/status request body
// Per PROP-002-T3: only 'status' is allowed; all five statuses are valid.
// No read-only guard — this is the only way to change status in either
// direction, including reverting to DRAFT.
// ---------------------------------------------------------------------------
const updateProposalStatusBodySchema = {
  type: 'object',
  required: ['status'],
  additionalProperties: false,
  properties: {
    status: {
      type: 'string',
      enum: ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'],
    },
  },
} as const;

// ---------------------------------------------------------------------------
// JSON Schema — ProposalLineDTO (used for response serialisation)
// Decimal fields (basePrice, overridePrice) are serialised as strings.
// ---------------------------------------------------------------------------
const proposalLineSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'proposalId', 'serviceItemId', 'name', 'basePrice', 'overridePrice', 'quantity'],
  properties: {
    id: { type: 'string' },
    proposalId: { type: 'string' },
    serviceItemId: { type: ['string', 'null'] },
    name: { type: 'string' },
    basePrice: { type: 'string' },
    overridePrice: { type: ['string', 'null'] },
    quantity: { type: 'integer' },
  },
} as const;

// ---------------------------------------------------------------------------
// JSON Schema — POST /proposals/:id/lines request body
// Per PROP-003-T2: serviceItemId and quantity are required; quantity >= 1.
// ---------------------------------------------------------------------------
const addLineBodySchema = {
  type: 'object',
  required: ['serviceItemId', 'quantity'],
  additionalProperties: false,
  properties: {
    serviceItemId: { type: 'string' },
    quantity: { type: 'integer', minimum: 1 },
  },
} as const;

// ---------------------------------------------------------------------------
// JSON Schema — PATCH /proposals/:proposalId/lines/:lineId request body
// Per PROP-004-T1: overridePrice must be a non-negative number or null.
// ---------------------------------------------------------------------------
const updateLineBodySchema = {
  type: 'object',
  required: ['overridePrice'],
  additionalProperties: false,
  properties: {
    overridePrice: {
      anyOf: [
        { type: 'number', minimum: 0 },
        { type: 'null' },
      ],
    },
  },
} as const;

// ---------------------------------------------------------------------------
// Helper: serialise a Prisma ProposalLine row to ProposalLineDTO
// Decimal fields are converted to strings to avoid floating-point issues.
// ---------------------------------------------------------------------------
function toLineDTO(line: {
  id: string;
  proposalId: string;
  serviceItemId: string | null;
  name: string;
  basePrice: { toString(): string };
  overridePrice: { toString(): string } | null;
  quantity: number;
}): ProposalLineDTO {
  return {
    id: line.id,
    proposalId: line.proposalId,
    serviceItemId: line.serviceItemId,
    name: line.name,
    basePrice: line.basePrice.toString(),
    overridePrice: line.overridePrice !== null ? line.overridePrice.toString() : null,
    quantity: line.quantity,
  };
}

// ---------------------------------------------------------------------------
// Helper: serialise a Prisma Proposal row to ProposalDTO
// ---------------------------------------------------------------------------
function toDTO(proposal: {
  id: string;
  clientName: string;
  date: Date;
  description: string | null;
  status: string;
  createdAt: Date;
}): ProposalDTO {
  return {
    id: proposal.id,
    clientName: proposal.clientName,
    date: proposal.date.toISOString(),
    description: proposal.description,
    status: proposal.status as ProposalDTO['status'],
    createdAt: proposal.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// JSON Schema — ProposalWithLinesDTO (used for GET /proposals/:id/full)
// Extends proposalSchema with a lines array and a computed total string.
// ---------------------------------------------------------------------------
const proposalWithLinesSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'clientName', 'date', 'description', 'status', 'createdAt', 'lines', 'total'],
  properties: {
    id: { type: 'string' },
    clientName: { type: 'string' },
    date: { type: 'string' },
    description: { type: ['string', 'null'] },
    status: { type: 'string' },
    createdAt: { type: 'string' },
    lines: {
      type: 'array',
      items: proposalLineSchema,
    },
    total: { type: 'string' },
  },
} as const;

// ---------------------------------------------------------------------------
// JSON Schema — ProposalSummaryDTO (used for GET /proposals response)
// additionalProperties: false ensures userId and other internal fields are
// never leaked. total is always a string (fixed-point decimal).
// ---------------------------------------------------------------------------
const proposalSummarySchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'clientName', 'date', 'status', 'total'],
  properties: {
    id: { type: 'string' },
    clientName: { type: 'string' },
    date: { type: 'string' },
    status: {
      type: 'string',
      enum: ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'],
    },
    total: { type: 'string' },
  },
} as const;

/**
 * Proposals routes plugin.
 *
 * HIST-001-T2: GET /proposals — list proposals with computed totals, sorted by date desc.
 * PROP-001-T2: POST /proposals — create a proposal with status DRAFT.
 * PROP-002-T1: GET /proposals/:id — read a proposal header.
 * PROP-002-T1: PATCH /proposals/:id — edit a proposal header (DRAFT only).
 * PROP-002-T3: PATCH /proposals/:id/status — change status in either direction.
 * PROP-004-T2: GET /proposals/:id/lines — list all line items for a proposal.
 * PROP-006-T1: GET /proposals/:id/full — proposal with lines and computed total.
 * PROP-007-T2: POST /proposals/:id/export — generate a PDF via Puppeteer.
 * PROP-009-T1: POST /proposals/:id/duplicate — full copy in a Prisma $transaction, status DRAFT.
 */
export default fp(async function proposalsPlugin(fastify: FastifyInstance) {
  // -------------------------------------------------------------------------
  // POST /proposals — create a new proposal for the authenticated user
  // Status is always set to DRAFT server-side; userId is derived from JWT.
  // -------------------------------------------------------------------------
  fastify.post<{
    Body: { clientName: string; date: string; description?: string };
  }>(
    '/proposals',
    {
      schema: {
        body: createProposalBodySchema,
        response: {
          201: proposalSchema,
        },
      },
    },
    async (request, reply) => {
      const { clientName, date, description } = request.body;

      const user = await getOrCreateUser(request.clerkUserId);

      const proposal = await db.proposal.create({
        data: {
          userId: user.id,
          clientName,
          date: new Date(date),
          description,
          status: 'DRAFT',
        },
      });

      return reply.status(201).send(toDTO(proposal));
    },
  );

  // -------------------------------------------------------------------------
  // GET /proposals — list all proposals for the authenticated user
  // Per HIST-001-T2: proposals are sorted by date descending; total is computed
  // per proposal as the sum of (overridePrice ?? basePrice) * quantity across
  // all lines. Returns an empty array when the user has no proposals.
  // Unauthenticated requests return 401 (handled by the Clerk JWT plugin).
  // -------------------------------------------------------------------------
  fastify.get(
    '/proposals',
    {
      schema: {
        response: {
          200: {
            type: 'array',
            items: proposalSummarySchema,
          },
        },
      },
    },
    async (request, reply) => {
      const user = await getOrCreateUser(request.clerkUserId);

      const proposals = await db.proposal.findMany({
        where: { userId: user.id },
        include: {
          lines: {
            select: { basePrice: true, overridePrice: true, quantity: true },
          },
        },
        orderBy: { date: 'desc' },
      });

      const result: ProposalSummaryDTO[] = proposals.map((proposal) => {
        const total = proposal.lines
          .reduce(
            (acc, l) =>
              acc + (l.overridePrice ?? l.basePrice).toNumber() * l.quantity,
            0,
          )
          .toFixed(2);

        return {
          id: proposal.id,
          clientName: proposal.clientName,
          date: proposal.date.toISOString(),
          status: proposal.status as ProposalSummaryDTO['status'],
          total,
        };
      });

      return reply.status(200).send(result);
    },
  );

  // -------------------------------------------------------------------------
  // GET /proposals/:id — return a single proposal for its owner
  // Returns 404 if not found, 403 if the requesting user is not the owner.
  // -------------------------------------------------------------------------
  fastify.get<{
    Params: { id: string };
  }>(
    '/proposals/:id',
    {
      schema: {
        response: {
          200: proposalSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;

      const user = await getOrCreateUser(request.clerkUserId);

      const proposal = await db.proposal.findUnique({ where: { id } });

      if (!proposal) {
        return reply.status(404).send({ error: 'Not found' });
      }

      if (proposal.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      return reply.status(200).send(toDTO(proposal));
    },
  );

  // -------------------------------------------------------------------------
  // PATCH /proposals/:id — update a proposal header (DRAFT proposals only)
  // Returns 404 if not found, 403 if not the owner, 409 if not DRAFT.
  // status and userId changes are rejected by the schema (additionalProperties: false).
  // -------------------------------------------------------------------------
  fastify.patch<{
    Params: { id: string };
    Body: {
      clientName?: string;
      date?: string;
      description?: string | null;
    };
  }>(
    '/proposals/:id',
    {
      schema: {
        body: updateProposalBodySchema,
        response: {
          200: proposalSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const patch = request.body;

      const user = await getOrCreateUser(request.clerkUserId);

      const existing = await db.proposal.findUnique({ where: { id } });

      if (!existing) {
        return reply.status(404).send({ error: 'Not found' });
      }

      if (existing.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      if (existing.status !== 'DRAFT') {
        return reply.status(409).send({ message: 'Only DRAFT proposals can be edited.' });
      }

      const updated = await db.proposal.update({
        where: { id },
        data: {
          ...(patch.clientName !== undefined && { clientName: patch.clientName }),
          ...(patch.date !== undefined && { date: new Date(patch.date) }),
          ...(patch.description !== undefined && { description: patch.description }),
        },
      });

      return reply.status(200).send(toDTO(updated));
    },
  );

  // -------------------------------------------------------------------------
  // PATCH /proposals/:id/status — change proposal status in either direction
  // Per PROP-002-T3: no read-only guard; this is the only way to mutate
  // status, including reverting a non-DRAFT proposal back to DRAFT.
  // Returns 404 if not found, 403 if not the owner, 400 if status is invalid.
  // -------------------------------------------------------------------------
  fastify.patch<{
    Params: { id: string };
    Body: { status: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' };
  }>(
    '/proposals/:id/status',
    {
      schema: {
        body: updateProposalStatusBodySchema,
        response: {
          200: proposalSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const { status } = request.body;

      const user = await getOrCreateUser(request.clerkUserId);

      const existing = await db.proposal.findUnique({ where: { id } });

      if (!existing) {
        return reply.status(404).send({ error: 'Not found' });
      }

      if (existing.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      const updated = await db.proposal.update({
        where: { id },
        data: { status },
      });

      return reply.status(200).send(toDTO(updated));
    },
  );

  // -------------------------------------------------------------------------
  // GET /proposals/:id/lines — list all line items for a proposal
  // Per PROP-004-T2: returns the full list so the edit page can display
  // effective prices and a grand total on load.
  // Returns 404 if proposal not found, 403 if not the owner.
  // -------------------------------------------------------------------------
  fastify.get<{
    Params: { id: string };
  }>(
    '/proposals/:id/lines',
    {
      schema: {
        response: {
          200: {
            type: 'array',
            items: proposalLineSchema,
          },
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;

      const user = await getOrCreateUser(request.clerkUserId);

      const proposal = await db.proposal.findUnique({ where: { id } });

      if (!proposal) {
        return reply.status(404).send({ error: 'Proposal not found' });
      }

      if (proposal.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      const lines = await db.proposalLine.findMany({
        where: { proposalId: id },
        orderBy: { id: 'asc' },
      });

      return reply.status(200).send(lines.map(toLineDTO));
    },
  );

  // -------------------------------------------------------------------------
  // GET /proposals/:id/full — full proposal view with lines and computed total
  // Per PROP-006-T1: returns all ProposalDTO fields plus lines array and total.
  // total = sum of (overridePrice ?? basePrice) * quantity across all lines.
  // Returns 404 if proposal not found, 403 if not the owner.
  // -------------------------------------------------------------------------
  fastify.get<{
    Params: { id: string };
  }>(
    '/proposals/:id/full',
    {
      schema: {
        response: {
          200: proposalWithLinesSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;

      const user = await getOrCreateUser(request.clerkUserId);

      const proposal = await db.proposal.findUnique({
        where: { id },
        include: { lines: { orderBy: { id: 'asc' } } },
      });

      if (!proposal) {
        return reply.status(404).send({ error: 'Not found' });
      }

      if (proposal.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      const total = proposal.lines
        .reduce(
          (sum, line) =>
            sum.plus(
              (line.overridePrice ?? line.basePrice).times(line.quantity),
            ),
          new Prisma.Decimal(0),
        )
        .toString();

      const result: ProposalWithLinesDTO = {
        ...toDTO(proposal),
        lines: proposal.lines.map(toLineDTO),
        total,
      };

      return reply.status(200).send(result);
    },
  );

  // -------------------------------------------------------------------------
  // POST /proposals/:id/lines — add a service line to a proposal
  // Per PROP-003-T2 / ADR-005: name and basePrice are copied from the rate
  // card at insertion time (snapshot semantics). A subsequent rate card update
  // must not alter the ProposalLine.basePrice.
  // Returns 404 if proposal/service not found, 403 for ownership mismatches,
  // 400 if the service item is inactive.
  // -------------------------------------------------------------------------
  fastify.post<{
    Params: { id: string };
    Body: { serviceItemId: string; quantity: number };
  }>(
    '/proposals/:id/lines',
    {
      schema: {
        body: addLineBodySchema,
        response: {
          201: proposalLineSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const { serviceItemId, quantity } = request.body;

      const user = await getOrCreateUser(request.clerkUserId);

      // Verify proposal exists and belongs to the requesting user
      const proposal = await db.proposal.findUnique({ where: { id } });

      if (!proposal) {
        return reply.status(404).send({ error: 'Proposal not found' });
      }

      if (proposal.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      // Load the service item — verify it exists, is owned by this user, and is active
      const serviceItem = await db.serviceItem.findUnique({ where: { id: serviceItemId } });

      if (!serviceItem) {
        return reply.status(404).send({ error: 'Service item not found' });
      }

      if (serviceItem.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      if (serviceItem.active === false) {
        return reply.status(400).send({ error: 'Service item is inactive' });
      }

      // ADR-005 snapshot copy: write name and basePrice from the rate card
      // at this moment in time. Future rate card changes will not affect this line.
      const line = await db.proposalLine.create({
        data: {
          proposalId: id,
          serviceItemId: serviceItem.id,
          name: serviceItem.name,
          basePrice: serviceItem.basePrice,
          overridePrice: null,
          quantity,
        },
      });

      return reply.status(201).send(toLineDTO(line));
    },
  );

  // -------------------------------------------------------------------------
  // PATCH /proposals/:proposalId/lines/:lineId — set or clear override price
  // Per PROP-004-T1: overridePrice must be a non-negative number or null.
  // Returns 404 if proposal/line not found, 403 for ownership mismatches.
  // -------------------------------------------------------------------------
  fastify.patch<{
    Params: { proposalId: string; lineId: string };
    Body: { overridePrice: number | null };
  }>(
    '/proposals/:proposalId/lines/:lineId',
    {
      schema: {
        body: updateLineBodySchema,
        response: {
          200: proposalLineSchema,
        },
      },
    },
    async (request, reply) => {
      const { proposalId, lineId } = request.params;
      const { overridePrice } = request.body;

      const user = await getOrCreateUser(request.clerkUserId);

      // Verify proposal exists and belongs to the requesting user
      const proposal = await db.proposal.findUnique({ where: { id: proposalId } });

      if (!proposal) {
        return reply.status(404).send({ error: 'Proposal not found' });
      }

      if (proposal.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      // Verify the line exists and belongs to this proposal
      const existingLine = await db.proposalLine.findUnique({ where: { id: lineId } });

      if (!existingLine || existingLine.proposalId !== proposalId) {
        return reply.status(404).send({ error: 'Line not found' });
      }

      const updatedLine = await db.proposalLine.update({
        where: { id: lineId },
        data: {
          overridePrice: overridePrice !== null ? new Prisma.Decimal(overridePrice) : null,
        },
      });

      return reply.status(200).send(toLineDTO(updatedLine));
    },
  );

  // -------------------------------------------------------------------------
  // DELETE /proposals/:proposalId/lines/:lineId — remove a line item
  // Per PROP-005-T1 / ADR-005: hard delete, no soft-delete needed.
  // Returns 200 with { id } of the deleted line, 404 if not found,
  // 403 for ownership mismatches.
  // -------------------------------------------------------------------------
  fastify.delete<{
    Params: { proposalId: string; lineId: string };
  }>(
    '/proposals/:proposalId/lines/:lineId',
    {
      schema: {
        response: {
          200: {
            type: 'object',
            additionalProperties: false,
            required: ['id'],
            properties: {
              id: { type: 'string' },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const { proposalId, lineId } = request.params;

      const user = await getOrCreateUser(request.clerkUserId);

      // Verify proposal exists and belongs to the requesting user
      const proposal = await db.proposal.findUnique({ where: { id: proposalId } });

      if (!proposal) {
        return reply.status(404).send({ error: 'Proposal not found' });
      }

      if (proposal.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      // Verify the line exists and belongs to this proposal
      const existingLine = await db.proposalLine.findUnique({ where: { id: lineId } });

      if (!existingLine || existingLine.proposalId !== proposalId) {
        return reply.status(404).send({ error: 'Line not found' });
      }

      await db.proposalLine.delete({ where: { id: lineId } });

      return reply.status(200).send({ id: lineId });
    },
  );

  // -------------------------------------------------------------------------
  // DELETE /proposals/:id — hard delete a proposal and cascade to its lines
  // Per PROP-008-T1: Prisma onDelete: Cascade on ProposalLine ensures all
  // associated lines are removed in the same database transaction.
  // Returns 200 { deleted: true, id } on success.
  // Returns 404 if not found, 403 if not the owner.
  // -------------------------------------------------------------------------
  fastify.delete<{
    Params: { id: string };
  }>(
    '/proposals/:id',
    {
      schema: {
        response: {
          200: {
            type: 'object',
            additionalProperties: false,
            required: ['deleted', 'id'],
            properties: {
              deleted: { type: 'boolean' },
              id: { type: 'string' },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;

      const user = await getOrCreateUser(request.clerkUserId);

      const proposal = await db.proposal.findUnique({ where: { id } });

      if (!proposal) {
        return reply.status(404).send({ error: 'Not found' });
      }

      if (proposal.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      // Prisma cascades the delete to all associated ProposalLine rows
      // because onDelete: Cascade is set on the FK in the schema.
      await db.proposal.delete({ where: { id } });

      return reply.status(200).send({ deleted: true, id });
    },
  );

  // -------------------------------------------------------------------------
  // POST /proposals/:id/duplicate — full copy of a proposal in a transaction
  // Per PROP-009-T1: copies clientName, description, and all ProposalLine rows
  // verbatim (name, basePrice, overridePrice, quantity, serviceItemId).
  // The duplicate always gets status DRAFT and date = today.
  // Returns 201 with the new ProposalDTO.
  // Returns 404 if not found, 403 if not the owner.
  // -------------------------------------------------------------------------
  fastify.post<{
    Params: { id: string };
  }>(
    '/proposals/:id/duplicate',
    {
      schema: {
        response: {
          201: proposalSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;

      const user = await getOrCreateUser(request.clerkUserId);

      // 1. Verify ownership of the source proposal and fetch its lines
      const source = await db.proposal.findUnique({
        where: { id },
        include: { lines: true },
      });

      if (!source) {
        return reply.status(404).send({ error: 'Not found' });
      }

      if (source.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      // 2. Create the duplicate and bulk-insert all lines in a single transaction
      const duplicate = await db.$transaction(async (tx) => {
        const newProposal = await tx.proposal.create({
          data: {
            userId: user.id,
            clientName: source.clientName,
            description: source.description,
            status: 'DRAFT',
            date: new Date(),
          },
        });

        if (source.lines.length > 0) {
          await tx.proposalLine.createMany({
            data: source.lines.map((line) => ({
              proposalId: newProposal.id,
              serviceItemId: line.serviceItemId,
              name: line.name,
              basePrice: line.basePrice,
              overridePrice: line.overridePrice,
              quantity: line.quantity,
            })),
          });
        }

        return newProposal;
      });

      return reply.status(201).send(toDTO(duplicate));
    },
  );

  // -------------------------------------------------------------------------
  // POST /proposals/:id/export — generate a PDF via Puppeteer
  // Per PROP-007-T2: renders the proposal HTML, opens a Puppeteer page,
  // generates a PDF, and streams it back as application/pdf.
  // Returns 404 if proposal not found, 403 if not the owner.
  // The browser singleton is reused across requests; only the page is closed.
  // -------------------------------------------------------------------------
  fastify.post<{
    Params: { id: string };
  }>(
    '/proposals/:id/export',
    {
      schema: {
        // Disable response serialisation — we're sending raw binary, not JSON.
        response: {},
      },
    },
    async (request, reply) => {
      const { id } = request.params;

      const user = await getOrCreateUser(request.clerkUserId);

      // 1. Load the full proposal with lines (same pattern as GET /full)
      const proposal = await db.proposal.findUnique({
        where: { id },
        include: { lines: { orderBy: { id: 'asc' } } },
      });

      if (!proposal) {
        return reply.status(404).send({ error: 'Not found' });
      }

      if (proposal.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      // 2. Compute the total (same logic as GET /full)
      const total = proposal.lines
        .reduce(
          (sum, line) =>
            sum.plus(
              (line.overridePrice ?? line.basePrice).times(line.quantity),
            ),
          new Prisma.Decimal(0),
        )
        .toString();

      // 3. Build the ProposalWithLinesDTO and render to HTML
      const proposalWithLines: ProposalWithLinesDTO = {
        ...toDTO(proposal),
        lines: proposal.lines.map(toLineDTO),
        total,
      };

      const html = renderProposalHtml(proposalWithLines);

      // 4. Open a Puppeteer page, render the HTML, and generate the PDF buffer
      const browser = await getBrowser();
      const page = await browser.newPage();

      try {
        await page.setContent(html, { waitUntil: 'load' });

        const pdfBuffer = await page.pdf({
          format: 'A4',
          printBackground: true,
          margin: { top: '20mm', bottom: '20mm', left: '15mm', right: '15mm' },
        });

        // 5. Build a safe filename from client name and date
        const safeName = proposal.clientName
          .replace(/[^a-zA-Z0-9_\- ]/g, '')
          .trim()
          .replace(/\s+/g, '-')
          .toLowerCase();
        const dateStr = proposal.date.toISOString().split('T')[0];
        const filename = `proposal-${safeName}-${dateStr}.pdf`;

        // 6. Stream the PDF binary back to the client
        return reply
          .status(200)
          .header('Content-Type', 'application/pdf')
          .header('Content-Disposition', `attachment; filename="${filename}"`)
          .send(Buffer.from(pdfBuffer));
      } finally {
        // 7. Always close the page — never close the browser singleton
        await page.close();
      }
    },
  );
});
