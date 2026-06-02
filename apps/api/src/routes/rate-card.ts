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

/**
 * Rate card routes plugin.
 *
 * RATE-001-T2: GET /rate-card — list service items for the authenticated user.
 * RATE-002-T1: POST /rate-card — create a new service item.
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
});
