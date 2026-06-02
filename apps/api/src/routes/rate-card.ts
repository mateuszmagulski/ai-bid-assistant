import fp from 'fastify-plugin';
import type { FastifyInstance } from 'fastify';
import type { ServiceItemDTO } from '@repo/types';
import { Prisma } from '@prisma/client';
import { getOrCreateUser } from '../lib/get-or-create-user.js';
import { db } from '../db.js';

// ---------------------------------------------------------------------------
// JSON Schema — ServiceItemDTO (used for response serialisation)
// additionalProperties: false ensures internal fields (userId, currency, etc.)
// are never leaked to the client.
// ---------------------------------------------------------------------------
const serviceItemSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'name', 'description', 'basePrice', 'active', 'createdAt'],
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    description: { type: ['string', 'null'] },
    basePrice: { type: 'string' },
    active: { type: 'boolean' },
    createdAt: { type: 'string' },
  },
} as const;

const serviceItemArraySchema = {
  type: 'array',
  items: serviceItemSchema,
} as const;

// ---------------------------------------------------------------------------
// Helper: serialise a Prisma ServiceItem row to ServiceItemDTO
// ---------------------------------------------------------------------------
function toDTO(item: {
  id: string;
  name: string;
  description: string | null;
  basePrice: { toString(): string };
  active: boolean;
  createdAt: Date;
}): ServiceItemDTO {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    basePrice: item.basePrice.toString(),
    active: item.active,
    createdAt: item.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// JSON Schema — POST /rate-card request body
// Per ADR-003: userId is never read from the request body.
// currency is not accepted — it is set by the database default ("PLN").
// ---------------------------------------------------------------------------
const createServiceItemBodySchema = {
  type: 'object',
  required: ['name', 'basePrice'],
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1 },
    description: { type: 'string' },
    basePrice: { type: 'number', exclusiveMinimum: 0 },
  },
} as const;

// ---------------------------------------------------------------------------
// JSON Schema — PATCH /rate-card/:id request body
// All fields are optional; minProperties: 1 rejects empty patch bodies.
// ---------------------------------------------------------------------------
const updateServiceItemBodySchema = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: {
    name: { type: 'string', minLength: 1 },
    description: { type: ['string', 'null'] },
    basePrice: { type: 'number', exclusiveMinimum: 0 },
    active: { type: 'boolean' },
  },
} as const;

/**
 * Rate card routes plugin.
 *
 * RATE-001-T2: GET /rate-card — list service items for the authenticated user.
 * RATE-002-T1: POST /rate-card — create a new service item.
 * RATE-003-T1: PATCH /rate-card/:id — edit a service item with ownership check.
 * RATE-004-T1: DELETE /rate-card/:id — soft delete (active: false) with ownership check.
 */
export default fp(async function rateCardPlugin(fastify: FastifyInstance) {
  // -------------------------------------------------------------------------
  // GET /rate-card — list all service items for the authenticated user
  // -------------------------------------------------------------------------
  fastify.get(
    '/rate-card',
    {
      schema: {
        response: {
          200: serviceItemArraySchema,
        },
      },
    },
    async (request, reply) => {
      const user = await getOrCreateUser(request.clerkUserId);

      const items = await db.serviceItem.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
      });

      return reply.status(200).send(items.map(toDTO));
    },
  );

  // -------------------------------------------------------------------------
  // POST /rate-card — create a new service item for the authenticated user
  // -------------------------------------------------------------------------
  fastify.post<{
    Body: { name: string; description?: string; basePrice: number };
  }>(
    '/rate-card',
    {
      schema: {
        body: createServiceItemBodySchema,
        response: {
          201: serviceItemSchema,
        },
      },
    },
    async (request, reply) => {
      const { name, description, basePrice } = request.body;

      const user = await getOrCreateUser(request.clerkUserId);

      const item = await db.serviceItem.create({
        data: {
          userId: user.id,
          name,
          description,
          basePrice: new Prisma.Decimal(basePrice),
          active: true,
        },
      });

      return reply.status(201).send(toDTO(item));
    },
  );

  // -------------------------------------------------------------------------
  // PATCH /rate-card/:id — edit a service item with ownership check
  // RATE-003-T1
  // -------------------------------------------------------------------------
  fastify.patch<{
    Params: { id: string };
    Body: {
      name?: string;
      description?: string | null;
      basePrice?: number;
      active?: boolean;
    };
  }>(
    '/rate-card/:id',
    {
      schema: {
        body: updateServiceItemBodySchema,
        response: {
          200: serviceItemSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const patch = request.body;

      const user = await getOrCreateUser(request.clerkUserId);

      const existing = await db.serviceItem.findUnique({ where: { id } });

      if (!existing) {
        return reply.status(404).send({ error: 'Not found' });
      }

      if (existing.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      const updated = await db.serviceItem.update({
        where: { id },
        data: {
          ...(patch.name !== undefined && { name: patch.name }),
          ...(patch.description !== undefined && { description: patch.description }),
          ...(patch.active !== undefined && { active: patch.active }),
          ...(patch.basePrice !== undefined && {
            basePrice: new Prisma.Decimal(patch.basePrice),
          }),
        },
      });

      return reply.status(200).send(toDTO(updated));
    },
  );

  // -------------------------------------------------------------------------
  // DELETE /rate-card/:id — soft delete (active: false) with ownership check
  // RATE-004-T1
  // Per ADR-005: no ProposalLine records are modified; snapshots remain intact.
  // -------------------------------------------------------------------------
  fastify.delete<{
    Params: { id: string };
  }>(
    '/rate-card/:id',
    {
      schema: {
        response: {
          200: serviceItemSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;

      const user = await getOrCreateUser(request.clerkUserId);

      const existing = await db.serviceItem.findUnique({ where: { id } });

      if (!existing) {
        return reply.status(404).send({ error: 'Not found' });
      }

      if (existing.userId !== user.id) {
        return reply.status(403).send({ error: 'Forbidden' });
      }

      const updated = await db.serviceItem.update({
        where: { id },
        data: { active: false },
      });

      return reply.status(200).send(toDTO(updated));
    },
  );
});
