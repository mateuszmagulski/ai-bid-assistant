import fp from 'fastify-plugin';
import type { FastifyInstance } from 'fastify';
import type { ProposalDTO } from '@repo/types';
import { getOrCreateUser } from '../lib/get-or-create-user.js';
import { db } from '../db.js';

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

/**
 * Proposals routes plugin.
 *
 * PROP-001-T2: POST /proposals — create a proposal with status DRAFT.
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
});
