/**
 * PROP-002-T1 — Integration tests for GET /proposals/:id and PATCH /proposals/:id
 *
 * Uses Fastify inject (no real HTTP server), mocks @clerk/backend verifyToken
 * to control authentication, and mocks the Prisma db module to avoid a live DB.
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import Fastify from 'fastify';

// ---------------------------------------------------------------------------
// Mock @clerk/backend before any imports that pull it in
// ---------------------------------------------------------------------------
jest.mock('@clerk/backend', () => ({
  verifyToken: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Mock the browser module so Jest does not attempt to launch real Chromium.
// These tests cover proposal header/status routes only — the PDF export route
// is tested in proposals-export.test.ts with a real browser.
// ---------------------------------------------------------------------------
jest.mock('../lib/browser', () => ({
  getBrowser: jest.fn(),
  closeBrowser: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Mock the Prisma db module before it is imported by route/helper modules.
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
    },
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
  };
};

// ---------------------------------------------------------------------------
// Test data helpers
// ---------------------------------------------------------------------------
const CLERK_USER_ID = 'user_test_clerk_001';
const INTERNAL_USER_ID = 'cuid_user_001';
const PROPOSAL_ID = 'cuid_proposal_001';
const OTHER_USER_ID = 'cuid_user_002';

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
// Build a fresh Fastify test app for each test
// ---------------------------------------------------------------------------
async function buildApp() {
  // Mirror the production AJV options from main.ts so that schema validation
  // behaviour (especially removeAdditional: false and coerceTypes: false) is identical in tests.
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

describe('Proposals API routes — GET and PATCH /proposals/:id', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    // resetAllMocks clears all mock.calls AND resets all mock implementations,
    // preventing return values from one test leaking into the next.
    jest.resetAllMocks();
    mockVerifyToken.mockResolvedValue({ sub: CLERK_USER_ID } as never);
    mockDb.user.upsert.mockResolvedValue(mockUser as never);
    app = await buildApp();
  });

  // -------------------------------------------------------------------------
  // GET /proposals/:id — happy path
  // -------------------------------------------------------------------------
  it('GET /proposals/:id returns 200 with ProposalDTO for the owner', async () => {
    const proposal = makeProposal();
    mockDb.proposal.findUnique.mockResolvedValue(proposal as never);

    const response = await app.inject({
      method: 'GET',
      url: `/proposals/${PROPOSAL_ID}`,
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(200);

    const body = JSON.parse(response.body);
    expect(body).toMatchObject({
      id: PROPOSAL_ID,
      clientName: 'Acme Corp',
      date: '2026-07-01T00:00:00.000Z',
      description: 'Website redesign project',
      status: 'DRAFT',
      createdAt: '2026-06-01T12:00:00.000Z',
    });
    // Internal fields must not be leaked
    expect(body).not.toHaveProperty('userId');
  });

  // -------------------------------------------------------------------------
  // GET /proposals/:id — 404 for non-existent ID
  // -------------------------------------------------------------------------
  it('GET /proposals/:id returns 404 for a non-existent proposal', async () => {
    mockDb.proposal.findUnique.mockResolvedValue(null as never);

    const response = await app.inject({
      method: 'GET',
      url: `/proposals/nonexistent-id`,
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(404);
    expect(mockDb.proposal.findUnique).toHaveBeenCalledWith({ where: { id: 'nonexistent-id' } });
  });

  // -------------------------------------------------------------------------
  // GET /proposals/:id — 403 for wrong user
  // -------------------------------------------------------------------------
  it('GET /proposals/:id returns 403 when the proposal belongs to a different user', async () => {
    const proposalOwnedByOther = makeProposal({ userId: OTHER_USER_ID });
    mockDb.proposal.findUnique.mockResolvedValue(proposalOwnedByOther as never);

    const response = await app.inject({
      method: 'GET',
      url: `/proposals/${PROPOSAL_ID}`,
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(403);
  });

  // -------------------------------------------------------------------------
  // PATCH /proposals/:id — happy path
  // -------------------------------------------------------------------------
  it('PATCH /proposals/:id returns 200 with updated ProposalDTO for a DRAFT proposal', async () => {
    const existing = makeProposal({ status: 'DRAFT' });
    const updated = makeProposal({ clientName: 'New Name' });

    mockDb.proposal.findUnique.mockResolvedValue(existing as never);
    mockDb.proposal.update.mockResolvedValue(updated as never);

    const response = await app.inject({
      method: 'PATCH',
      url: `/proposals/${PROPOSAL_ID}`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ clientName: 'New Name' }),
    });

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({ clientName: 'New Name' });
    expect(mockDb.proposal.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: PROPOSAL_ID }, data: { clientName: 'New Name' } }),
    );
  });

  // -------------------------------------------------------------------------
  // PATCH /proposals/:id — 404 for non-existent ID
  // -------------------------------------------------------------------------
  it('PATCH /proposals/:id returns 404 for a non-existent proposal', async () => {
    mockDb.proposal.findUnique.mockResolvedValue(null as never);

    const response = await app.inject({
      method: 'PATCH',
      url: `/proposals/nonexistent-id`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ clientName: 'New Name' }),
    });

    expect(response.statusCode).toBe(404);
    expect(mockDb.proposal.update).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // PATCH /proposals/:id — 403 for wrong user
  // -------------------------------------------------------------------------
  it('PATCH /proposals/:id returns 403 when the proposal belongs to a different user', async () => {
    const proposalOwnedByOther = makeProposal({ userId: OTHER_USER_ID, status: 'DRAFT' });
    mockDb.proposal.findUnique.mockResolvedValue(proposalOwnedByOther as never);

    const response = await app.inject({
      method: 'PATCH',
      url: `/proposals/${PROPOSAL_ID}`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ clientName: 'Hacked Name' }),
    });

    expect(response.statusCode).toBe(403);
    expect(mockDb.proposal.update).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // PATCH /proposals/:id — 409 when proposal is not DRAFT
  // -------------------------------------------------------------------------
  it('PATCH /proposals/:id returns 409 when the proposal status is SENT', async () => {
    const sentProposal = makeProposal({ status: 'SENT' });
    mockDb.proposal.findUnique.mockResolvedValue(sentProposal as never);

    const response = await app.inject({
      method: 'PATCH',
      url: `/proposals/${PROPOSAL_ID}`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ clientName: 'New Name' }),
    });

    expect(response.statusCode).toBe(409);
    expect(JSON.parse(response.body)).toMatchObject({ message: 'Only DRAFT proposals can be edited.' });
    expect(mockDb.proposal.update).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // PATCH /proposals/:id — 400 when body includes `status` (additionalProperties: false)
  // -------------------------------------------------------------------------
  it('PATCH /proposals/:id returns 400 when body includes the status field', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: `/proposals/${PROPOSAL_ID}`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ status: 'SENT' }),
    });

    expect(response.statusCode).toBe(400);
    expect(mockDb.proposal.findUnique).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // PATCH /proposals/:id — 400 when body includes `userId` (additionalProperties: false)
  // -------------------------------------------------------------------------
  it('PATCH /proposals/:id returns 400 when body includes the userId field', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: `/proposals/${PROPOSAL_ID}`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ userId: 'injected-id', clientName: 'Legit Name' }),
    });

    expect(response.statusCode).toBe(400);
    expect(mockDb.proposal.findUnique).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // PATCH /proposals/:id — 400 when body is empty (minProperties: 1)
  // -------------------------------------------------------------------------
  it('PATCH /proposals/:id returns 400 when body is empty', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: `/proposals/${PROPOSAL_ID}`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({}),
    });

    expect(response.statusCode).toBe(400);
    expect(mockDb.proposal.findUnique).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Unauthenticated requests return 401
  // -------------------------------------------------------------------------
  describe('Unauthenticated requests return 401', () => {
    it('GET /proposals/:id without token returns 401', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/proposals/${PROPOSAL_ID}`,
      });
      expect(response.statusCode).toBe(401);
    });

    it('PATCH /proposals/:id without token returns 401', async () => {
      const response = await app.inject({
        method: 'PATCH',
        url: `/proposals/${PROPOSAL_ID}`,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ clientName: 'New Name' }),
      });
      expect(response.statusCode).toBe(401);
    });
  });
});
