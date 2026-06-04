/**
 * PROP-ALL-T1 — Integration tests for proposal CRUD
 *
 * Covers:
 *   POST   /proposals             — create, 400 validation, 401 unauthenticated
 *   DELETE /proposals/:id         — 200 success, 401, 403 wrong user, 404 not found
 *   PATCH  /proposals/:id/status  — 200 success, 401, 403 wrong user, 404 not found, 400 bad status
 *   POST   /proposals/:id/duplicate — 201 success, 401, 403 wrong user, 404 not found
 *
 * Uses Fastify inject (no real HTTP server), mocks @clerk/backend verifyToken
 * to control authentication, and mocks the Prisma db module to avoid a live DB.
 * Puppeteer modules are also mocked to prevent ESM import errors.
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import Fastify from 'fastify';

// ---------------------------------------------------------------------------
// Mock @clerk/backend BEFORE any imports that pull it in
// ---------------------------------------------------------------------------
jest.mock('@clerk/backend', () => ({
  verifyToken: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Mock puppeteer-dependent modules BEFORE any imports pull them in.
// proposals.ts imports browser.ts and proposal-html.ts which are not needed
// for these tests. Mocking avoids ESM-in-Jest issues with the puppeteer package.
// ---------------------------------------------------------------------------
jest.mock('../lib/browser', () => ({
  getBrowser: jest.fn(),
}));

jest.mock('../lib/proposal-html', () => ({
  renderProposalHtml: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Mock the Prisma db module BEFORE it is imported by route/helper modules.
// ---------------------------------------------------------------------------
jest.mock('../db', () => ({
  db: {
    user: {
      upsert: jest.fn(),
    },
    proposal: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn(),
    $disconnect: jest.fn(),
  },
}));

import { verifyToken } from '@clerk/backend';
import { db } from '../db';
import clerkAuthPlugin from '../plugins/clerk-auth';
import proposalsPlugin from '../routes/proposals';

// ---------------------------------------------------------------------------
// Typed mock helpers
// ---------------------------------------------------------------------------
const mockVerifyToken = verifyToken as jest.MockedFunction<typeof verifyToken>;
const mockDb = db as {
  user: { upsert: jest.MockedFunction<() => Promise<unknown>> };
  proposal: {
    create: jest.MockedFunction<() => Promise<unknown>>;
    findUnique: jest.MockedFunction<() => Promise<unknown>>;
    update: jest.MockedFunction<() => Promise<unknown>>;
    delete: jest.MockedFunction<() => Promise<unknown>>;
  };
  $transaction: jest.MockedFunction<(fn: (tx: unknown) => Promise<unknown>) => Promise<unknown>>;
};

// ---------------------------------------------------------------------------
// Test data constants
// ---------------------------------------------------------------------------
const CLERK_USER_ID = 'user_test_clerk_crud_001';
const INTERNAL_USER_ID = 'cuid_user_crud_001';
const PROPOSAL_ID = 'cuid_proposal_crud_001';
const OTHER_USER_ID = 'cuid_user_crud_other_001';

const mockUser = { id: INTERNAL_USER_ID, clerkId: CLERK_USER_ID };

function makeProposal(overrides: Partial<{
  id: string;
  userId: string;
  clientName: string;
  date: Date;
  description: string | null;
  status: string;
  createdAt: Date;
}> = {}) {
  return {
    id: PROPOSAL_ID,
    userId: INTERNAL_USER_ID,
    clientName: 'Acme Corp',
    date: new Date('2026-07-01T00:00:00.000Z'),
    description: 'Website redesign project',
    status: 'DRAFT',
    createdAt: new Date('2026-06-01T12:00:00.000Z'),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Build a fresh Fastify test app for each test.
// Mirror production AJV options from main.ts for identical validation behaviour.
// ---------------------------------------------------------------------------
async function buildApp() {
  const app = Fastify({
    logger: false,
    ajv: {
      customOptions: {
        strict: true,
        allErrors: true,
        removeAdditional: false,
        coerceTypes: false,
      },
    },
  });
  app.register(clerkAuthPlugin);
  app.register(proposalsPlugin);
  await app.ready();
  return app;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Proposal CRUD API routes — PROP-ALL-T1', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    jest.resetAllMocks();
    mockVerifyToken.mockResolvedValue({ sub: CLERK_USER_ID } as never);
    mockDb.user.upsert.mockResolvedValue(mockUser as never);
    app = await buildApp();
  });

  // ===========================================================================
  // POST /proposals
  // ===========================================================================

  describe('POST /proposals', () => {
    // -------------------------------------------------------------------------
    // Happy path: valid payload returns 201 with ProposalDTO
    // -------------------------------------------------------------------------
    it('returns 201 with ProposalDTO when payload is valid', async () => {
      const created = makeProposal({ status: 'DRAFT' });
      mockDb.proposal.create.mockResolvedValue(created as never);

      const response = await app.inject({
        method: 'POST',
        url: '/proposals',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          clientName: 'Acme Corp',
          date: '2026-07-01',
          description: 'Website redesign project',
        }),
      });

      expect(response.statusCode).toBe(201);

      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        id: PROPOSAL_ID,
        clientName: 'Acme Corp',
        date: '2026-07-01T00:00:00.000Z',
        description: 'Website redesign project',
        status: 'DRAFT',
        createdAt: '2026-06-01T12:00:00.000Z',
      });
      // Internal userId must not be leaked
      expect(body).not.toHaveProperty('userId');
    });

    // -------------------------------------------------------------------------
    // Status is always DRAFT regardless of any submitted value
    // (the route ignores status from the request body via additionalProperties: false)
    // -------------------------------------------------------------------------
    it('creates a proposal with status DRAFT and derives userId from JWT', async () => {
      const created = makeProposal({ status: 'DRAFT', userId: INTERNAL_USER_ID });
      mockDb.proposal.create.mockResolvedValue(created as never);

      await app.inject({
        method: 'POST',
        url: '/proposals',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ clientName: 'New Client', date: '2026-07-01' }),
      });

      expect(mockDb.proposal.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'DRAFT',
            userId: INTERNAL_USER_ID,
          }),
        }),
      );
    });

    // -------------------------------------------------------------------------
    // 400 — missing required field `clientName`
    // -------------------------------------------------------------------------
    it('returns 400 when clientName is missing', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/proposals',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ date: '2026-07-01' }),
      });

      expect(response.statusCode).toBe(400);
      expect(mockDb.proposal.create).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 400 — missing required field `date`
    // -------------------------------------------------------------------------
    it('returns 400 when date is missing', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/proposals',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ clientName: 'Acme Corp' }),
      });

      expect(response.statusCode).toBe(400);
      expect(mockDb.proposal.create).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 400 — blank clientName (minLength: 1 violated)
    // -------------------------------------------------------------------------
    it('returns 400 when clientName is blank', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/proposals',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ clientName: '', date: '2026-07-01' }),
      });

      expect(response.statusCode).toBe(400);
      expect(mockDb.proposal.create).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 400 — invalid date format (schema requires format: 'date')
    // -------------------------------------------------------------------------
    it('returns 400 when date is not a valid ISO 8601 date string', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/proposals',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ clientName: 'Acme Corp', date: 'not-a-date' }),
      });

      expect(response.statusCode).toBe(400);
      expect(mockDb.proposal.create).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 400 — additionalProperties: false rejects `status` in request body
    // -------------------------------------------------------------------------
    it('returns 400 when status is included in the request body', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/proposals',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ clientName: 'Acme Corp', date: '2026-07-01', status: 'SENT' }),
      });

      expect(response.statusCode).toBe(400);
      expect(mockDb.proposal.create).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 401 — unauthenticated request
    // -------------------------------------------------------------------------
    it('returns 401 for an unauthenticated request', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/proposals',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ clientName: 'Acme Corp', date: '2026-07-01' }),
      });

      expect(response.statusCode).toBe(401);
      expect(mockDb.proposal.create).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // DELETE /proposals/:id
  // ===========================================================================

  describe('DELETE /proposals/:id', () => {
    // -------------------------------------------------------------------------
    // Happy path: owner deletes their own proposal — returns 200 { deleted, id }
    // -------------------------------------------------------------------------
    it('returns 200 with { deleted: true, id } when the owner deletes a proposal', async () => {
      const proposal = makeProposal();
      mockDb.proposal.findUnique.mockResolvedValue(proposal as never);
      mockDb.proposal.delete.mockResolvedValue(proposal as never);

      const response = await app.inject({
        method: 'DELETE',
        url: `/proposals/${PROPOSAL_ID}`,
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toMatchObject({ deleted: true, id: PROPOSAL_ID });

      expect(mockDb.proposal.delete).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: PROPOSAL_ID } }),
      );
    });

    // -------------------------------------------------------------------------
    // 401 — unauthenticated request
    // -------------------------------------------------------------------------
    it('returns 401 for an unauthenticated request', async () => {
      const response = await app.inject({
        method: 'DELETE',
        url: `/proposals/${PROPOSAL_ID}`,
      });

      expect(response.statusCode).toBe(401);
      expect(mockDb.proposal.delete).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 403 — proposal belongs to a different user
    // -------------------------------------------------------------------------
    it('returns 403 when the proposal belongs to a different user', async () => {
      const proposalOwnedByOther = makeProposal({ userId: OTHER_USER_ID });
      mockDb.proposal.findUnique.mockResolvedValue(proposalOwnedByOther as never);

      const response = await app.inject({
        method: 'DELETE',
        url: `/proposals/${PROPOSAL_ID}`,
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(403);
      expect(mockDb.proposal.delete).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 404 — proposal does not exist
    // -------------------------------------------------------------------------
    it('returns 404 when the proposal does not exist', async () => {
      mockDb.proposal.findUnique.mockResolvedValue(null as never);

      const response = await app.inject({
        method: 'DELETE',
        url: '/proposals/nonexistent-id',
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(404);
      expect(mockDb.proposal.delete).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // PATCH /proposals/:id/status
  // ===========================================================================

  describe('PATCH /proposals/:id/status', () => {
    // -------------------------------------------------------------------------
    // Happy path: owner changes status to SENT — returns 200 ProposalDTO
    // -------------------------------------------------------------------------
    it('returns 200 with updated ProposalDTO when status is changed to SENT', async () => {
      const existing = makeProposal({ status: 'DRAFT' });
      const updated = makeProposal({ status: 'SENT' });

      mockDb.proposal.findUnique.mockResolvedValue(existing as never);
      mockDb.proposal.update.mockResolvedValue(updated as never);

      const response = await app.inject({
        method: 'PATCH',
        url: `/proposals/${PROPOSAL_ID}/status`,
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'SENT' }),
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toMatchObject({ id: PROPOSAL_ID, status: 'SENT' });

      expect(mockDb.proposal.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: PROPOSAL_ID }, data: { status: 'SENT' } }),
      );
    });

    // -------------------------------------------------------------------------
    // Happy path: revert a non-DRAFT proposal back to DRAFT (no guard on this endpoint)
    // -------------------------------------------------------------------------
    it('allows reverting status from SENT back to DRAFT', async () => {
      const existing = makeProposal({ status: 'SENT' });
      const reverted = makeProposal({ status: 'DRAFT' });

      mockDb.proposal.findUnique.mockResolvedValue(existing as never);
      mockDb.proposal.update.mockResolvedValue(reverted as never);

      const response = await app.inject({
        method: 'PATCH',
        url: `/proposals/${PROPOSAL_ID}/status`,
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'DRAFT' }),
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toMatchObject({ status: 'DRAFT' });
    });

    // -------------------------------------------------------------------------
    // All five statuses are accepted: ACCEPTED, REJECTED, EXPIRED
    // -------------------------------------------------------------------------
    it.each([
      ['ACCEPTED'],
      ['REJECTED'],
      ['EXPIRED'],
    ])('returns 200 when status is changed to %s', async (newStatus) => {
      const existing = makeProposal({ status: 'DRAFT' });
      const updated = makeProposal({ status: newStatus });

      mockDb.proposal.findUnique.mockResolvedValue(existing as never);
      mockDb.proposal.update.mockResolvedValue(updated as never);

      const response = await app.inject({
        method: 'PATCH',
        url: `/proposals/${PROPOSAL_ID}/status`,
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: newStatus }),
      });

      expect(response.statusCode).toBe(200);
    });

    // -------------------------------------------------------------------------
    // 400 — invalid status value (not in enum)
    // -------------------------------------------------------------------------
    it('returns 400 when status is not a valid enum value', async () => {
      const response = await app.inject({
        method: 'PATCH',
        url: `/proposals/${PROPOSAL_ID}/status`,
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'UNKNOWN_STATUS' }),
      });

      expect(response.statusCode).toBe(400);
      expect(mockDb.proposal.update).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 400 — missing status field
    // -------------------------------------------------------------------------
    it('returns 400 when status field is missing from request body', async () => {
      const response = await app.inject({
        method: 'PATCH',
        url: `/proposals/${PROPOSAL_ID}/status`,
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({}),
      });

      expect(response.statusCode).toBe(400);
      expect(mockDb.proposal.update).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 401 — unauthenticated request
    // -------------------------------------------------------------------------
    it('returns 401 for an unauthenticated request', async () => {
      const response = await app.inject({
        method: 'PATCH',
        url: `/proposals/${PROPOSAL_ID}/status`,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'SENT' }),
      });

      expect(response.statusCode).toBe(401);
      expect(mockDb.proposal.update).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 403 — proposal belongs to a different user
    // -------------------------------------------------------------------------
    it('returns 403 when the proposal belongs to a different user', async () => {
      const proposalOwnedByOther = makeProposal({ userId: OTHER_USER_ID });
      mockDb.proposal.findUnique.mockResolvedValue(proposalOwnedByOther as never);

      const response = await app.inject({
        method: 'PATCH',
        url: `/proposals/${PROPOSAL_ID}/status`,
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'SENT' }),
      });

      expect(response.statusCode).toBe(403);
      expect(mockDb.proposal.update).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 404 — proposal does not exist
    // -------------------------------------------------------------------------
    it('returns 404 when the proposal does not exist', async () => {
      mockDb.proposal.findUnique.mockResolvedValue(null as never);

      const response = await app.inject({
        method: 'PATCH',
        url: '/proposals/nonexistent-id/status',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'SENT' }),
      });

      expect(response.statusCode).toBe(404);
      expect(mockDb.proposal.update).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // POST /proposals/:id/duplicate
  // ===========================================================================

  describe('POST /proposals/:id/duplicate', () => {
    const DUPLICATE_PROPOSAL_ID = 'cuid_proposal_crud_duplicate_001';

    // Helper: a proposal with lines (for duplication tests)
    function makeProposalWithLines(overrides: Partial<ReturnType<typeof makeProposal>> = {}) {
      return {
        ...makeProposal(overrides),
        lines: [
          {
            id: 'cuid_line_crud_001',
            proposalId: PROPOSAL_ID,
            serviceItemId: 'cuid_service_crud_001',
            name: 'Web Design',
            basePrice: { toString: () => '150.00' },
            overridePrice: null,
            quantity: 2,
          },
        ],
      };
    }

    // -------------------------------------------------------------------------
    // Happy path: owner duplicates their proposal — returns 201 with new ProposalDTO
    // -------------------------------------------------------------------------
    it('returns 201 with a new ProposalDTO when the owner duplicates a proposal', async () => {
      const source = makeProposalWithLines();
      const duplicate = makeProposal({
        id: DUPLICATE_PROPOSAL_ID,
        clientName: 'Acme Corp',
        status: 'DRAFT',
      });

      mockDb.proposal.findUnique.mockResolvedValue(source as never);

      // $transaction calls its callback with a mock tx; tx.proposal.create returns the duplicate
      mockDb.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
        const mockTx = {
          proposal: {
            create: jest.fn().mockResolvedValue(duplicate),
          },
          proposalLine: {
            createMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
        };
        return fn(mockTx);
      });

      const response = await app.inject({
        method: 'POST',
        url: `/proposals/${PROPOSAL_ID}/duplicate`,
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(201);

      const body = JSON.parse(response.body);
      expect(body).toMatchObject({
        id: DUPLICATE_PROPOSAL_ID,
        clientName: 'Acme Corp',
        status: 'DRAFT',
      });
      // Internal userId must not be leaked
      expect(body).not.toHaveProperty('userId');
    });

    // -------------------------------------------------------------------------
    // The duplicate always gets status DRAFT regardless of source status
    // -------------------------------------------------------------------------
    it('creates the duplicate with status DRAFT even when source has status SENT', async () => {
      const source = makeProposalWithLines({ status: 'SENT' });
      const duplicate = makeProposal({
        id: DUPLICATE_PROPOSAL_ID,
        status: 'DRAFT',
      });

      mockDb.proposal.findUnique.mockResolvedValue(source as never);

      mockDb.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
        const mockTx = {
          proposal: {
            create: jest.fn().mockResolvedValue(duplicate),
          },
          proposalLine: {
            createMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
        };
        return fn(mockTx);
      });

      // We need to capture what data was passed to tx.proposal.create
      let capturedCreateData: unknown;
      mockDb.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
        const mockTx = {
          proposal: {
            create: jest.fn().mockImplementation((args: unknown) => {
              capturedCreateData = args;
              return Promise.resolve(duplicate);
            }),
          },
          proposalLine: {
            createMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
        };
        return fn(mockTx);
      });

      const response = await app.inject({
        method: 'POST',
        url: `/proposals/${PROPOSAL_ID}/duplicate`,
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(201);

      // Verify the transaction created the new proposal with status DRAFT
      const createArgs = capturedCreateData as { data: { status: string } };
      expect(createArgs.data.status).toBe('DRAFT');
    });

    // -------------------------------------------------------------------------
    // 401 — unauthenticated request
    // -------------------------------------------------------------------------
    it('returns 401 for an unauthenticated request', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/proposals/${PROPOSAL_ID}/duplicate`,
      });

      expect(response.statusCode).toBe(401);
      expect(mockDb.$transaction).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 403 — proposal belongs to a different user
    // -------------------------------------------------------------------------
    it('returns 403 when the source proposal belongs to a different user', async () => {
      const proposalOwnedByOther = makeProposalWithLines({ userId: OTHER_USER_ID });
      mockDb.proposal.findUnique.mockResolvedValue(proposalOwnedByOther as never);

      const response = await app.inject({
        method: 'POST',
        url: `/proposals/${PROPOSAL_ID}/duplicate`,
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(403);
      expect(mockDb.$transaction).not.toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // 404 — source proposal does not exist
    // -------------------------------------------------------------------------
    it('returns 404 when the source proposal does not exist', async () => {
      mockDb.proposal.findUnique.mockResolvedValue(null as never);

      const response = await app.inject({
        method: 'POST',
        url: '/proposals/nonexistent-id/duplicate',
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(404);
      expect(mockDb.$transaction).not.toHaveBeenCalled();
    });
  });
});
