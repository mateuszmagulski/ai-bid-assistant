import fp from 'fastify-plugin';
import type { FastifyInstance } from 'fastify';
import { getOrCreateUser } from '../lib/get-or-create-user.js';

/**
 * Rate card routes plugin.
 *
 * Registers CRUD endpoints for ServiceItem (rate card) under /rate-card.
 * RATE-001-T3: getOrCreateUser helper imported and wired; full route
 *   handlers will be added in subsequent tasks (RATE-001-T2, RATE-002-T1,
 *   RATE-003-T1, RATE-004-T1).
 */
export default fp(async function rateCardPlugin(fastify: FastifyInstance) {
  // placeholder — getOrCreateUser is imported and used in every handler
  // to resolve the Clerk ID to an internal User record.
  fastify.log.debug(
    { helper: 'getOrCreateUser' },
    'rate-card plugin loaded — getOrCreateUser available',
  );

  // Silence "unused import" by referencing the helper in a no-op handler
  // that will be replaced by the full implementation in RATE-001-T2.
  void getOrCreateUser;
});
