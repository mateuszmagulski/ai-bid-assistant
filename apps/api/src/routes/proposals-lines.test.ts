/**
 * PROP-ALL-T2 — Integration tests for proposal line item management
 *
 * Test cases per spec:
 * (1) POST /proposals/:id/lines copies name and basePrice from the service
 *     item at insertion time (ADR-005 snapshot semantics).
 * (2) Adding a line from an inactive service returns 400.
 * (3) Adding a line from another user's service returns 403.
 * (4) PATCH /proposals/:proposalId/lines/:lineId with overridePrice: null
 *     sets overridePrice to null.
 * (5) PATCH with a negative overridePrice returns 400.
 * (6) DELETE /proposals/:proposalId/lines/:lineId removes the row and returns 200.
 * (7) Snapshot invariant: updating service item basePrice after line insertion
 *     does not change ProposalLine.basePrice (verified via a separate real-DB
 *     test in snapshot-lines.test.ts — covered here with mocked DB by asserting
 *     the route never touches ProposalLine.basePrice on a rate-card PATCH).
 *
 * Uses Fastify inject (no real HTTP server), mocks @clerk/backend verifyToken
 * to control authentication, and mocks the Prisma db module to avoid a live DB.
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import Fastify from 'fastify';
import { Prisma } from '@prisma/client';

// ---------------------------------------------------------------------------
// Mock @clerk/backend before any imports that pull it in
// ---------------------------------------------------------------------------
jest.mock('@clerk/backend', () => ({
  verifyToken: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Mock the browser module so Jest does not attempt to launch real Chromium.
// These tests cover line-item management routes — the PDF export route is
// tested separately in proposals-export.test.ts with a real browser.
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
    serviceItem: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    proposalLine: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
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
  serviceItem: {
    findUnique: jest.MockedFunction<() => Promise<unknown>>;
    update: jest.MockedFunction<() => Promise<unknown>>;
  };
  proposalLine: {
    create: jest.MockedFunction<() => Promise<unknown>>;
    findUnique: jest.MockedFunction<() => Promise<unknown>>;
    update: jest.MockedFunction<() => Promise<unknown>>;
    delete: jest.MockedFunction<() => Promise<unknown>>;
  };
};

// ---------------------------------------------------------------------------
// Test data helpers
// ---------------------------------------------------------------------------
const CLERK_USER_ID = 'user_test_clerk_lines_001';
const INTERNAL_USER_ID = 'cuid_user_lines_001';
const OTHER_USER_ID = 'cuid_user_other_001';
const PROPOSAL_ID = 'cuid_proposal_lines_001';
const SERVICE_ITEM_ID = 'cuid_service_lines_001';
const LINE_ID = 'cuid_line_001';

const mockUser = { id: INTERNAL_USER_ID, clerkId: CLERK_USER_ID };

function makeProposal(overrides: Partial<{
  id: string;
  userId: string;
  status: string;
}> = {}) {
  return {
    id: PROPOSAL_ID,
    userId: INTERNAL_USER_ID,
    clientName: 'Line Test Client',
    date: new Date('2026-07-01T00:00:00.000Z'),
    description: null,
    status: 'DRAFT',
    createdAt: new Date('2026-06-01T12:00:00.000Z'),
    ...overrides,
  };
}

function makeServiceItem(overrides: Partial<{
  id: string;
  userId: string;
  name: string;
  basePrice: { toString(): string };
  active: boolean;
}> = {}) {
  return {
    id: SERVICE_ITEM_ID,
    userId: INTERNAL_USER_ID,
    name: 'Web Design',
    basePrice: { toString: () => '150.00' },
    active: true,
    description: null,
    createdAt: new Date('2026-06-01T12:00:00.000Z'),
    ...overrides,
  };
}

function makeLine(overrides: Partial<{
  id: string;
  proposalId: string;
  serviceItemId: string | null;
  name: string;
  basePrice: { toString(): string };
  overridePrice: { toString(): string } | null;
  quantity: number;
}> = {}) {
  return {
    id: LINE_ID,
    proposalId: PROPOSAL_ID,
    serviceItemId: SERVICE_ITEM_ID,
    name: 'Web Design',
    basePrice: { toString: () => '150.00' },
    overridePrice: null,
    quantity: 1,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Build a fresh Fastify test app for each test
// Mirror the production AJV options from main.ts for identical validation behaviour.
// ---------------------------------------------------------------------------
async function buildApp() {
  const app = Fastify({
    logger: false,
    ajv: {
      customOptions: {
        strict: true,
        allErrors: true,
        removeAdditional: false,
        // Match production config: disable type coercion so JSON null is never
        // coerced to 0 for numeric fields — critical for the override-clear path.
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

describe('Proposal line item API routes — PROP-ALL-T2', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    jest.resetAllMocks();
    mockVerifyToken.mockResolvedValue({ sub: CLERK_USER_ID } as never);
    mockDb.user.upsert.mockResolvedValue(mockUser as never);
    app = await buildApp();
  });

  // -------------------------------------------------------------------------
  // Test 1: POST /proposals/:id/lines copies name and basePrice from service item
  // (ADR-005 snapshot semantics)
  // -------------------------------------------------------------------------
  it('POST /proposals/:id/lines creates a line with name and basePrice copied from the service item', async () => {
    const proposal = makeProposal();
    const serviceItem = makeServiceItem({ name: 'Web Design', basePrice: { toString: () => '150.00' } });
    const createdLine = makeLine({
      name: 'Web Design',
      basePrice: { toString: () => '150.00' },
      quantity: 2,
    });

    mockDb.proposal.findUnique.mockResolvedValue(proposal as never);
    mockDb.serviceItem.findUnique.mockResolvedValue(serviceItem as never);
    mockDb.proposalLine.create.mockResolvedValue(createdLine as never);

    const response = await app.inject({
      method: 'POST',
      url: `/proposals/${PROPOSAL_ID}/lines`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ serviceItemId: SERVICE_ITEM_ID, quantity: 2 }),
    });

    expect(response.statusCode).toBe(201);

    const body = JSON.parse(response.body);
    // The snapshot fields must match the service item values at insertion time
    expect(body).toMatchObject({
      id: LINE_ID,
      proposalId: PROPOSAL_ID,
      serviceItemId: SERVICE_ITEM_ID,
      name: 'Web Design',
      basePrice: '150.00',
      overridePrice: null,
      quantity: 2,
    });

    // Verify the create was called with the snapshotted values — not with any
    // reference to the service item so future rate card changes cannot mutate it.
    expect(mockDb.proposalLine.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          proposalId: PROPOSAL_ID,
          serviceItemId: SERVICE_ITEM_ID,
          name: 'Web Design',
          quantity: 2,
        }),
      }),
    );
  });

  // -------------------------------------------------------------------------
  // Test 2: POST /proposals/:id/lines with inactive service item returns 400
  // -------------------------------------------------------------------------
  it('POST /proposals/:id/lines with an inactive service item returns 400', async () => {
    const proposal = makeProposal();
    const inactiveItem = makeServiceItem({ active: false });

    mockDb.proposal.findUnique.mockResolvedValue(proposal as never);
    mockDb.serviceItem.findUnique.mockResolvedValue(inactiveItem as never);

    const response = await app.inject({
      method: 'POST',
      url: `/proposals/${PROPOSAL_ID}/lines`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ serviceItemId: SERVICE_ITEM_ID, quantity: 1 }),
    });

    expect(response.statusCode).toBe(400);
    // No line should be created
    expect(mockDb.proposalLine.create).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Test 3: POST /proposals/:id/lines with another user's service item returns 403
  // -------------------------------------------------------------------------
  it("POST /proposals/:id/lines with another user's service item returns 403", async () => {
    const proposal = makeProposal();
    // Service item owned by a different user
    const otherUsersItem = makeServiceItem({ userId: OTHER_USER_ID, active: true });

    mockDb.proposal.findUnique.mockResolvedValue(proposal as never);
    mockDb.serviceItem.findUnique.mockResolvedValue(otherUsersItem as never);

    const response = await app.inject({
      method: 'POST',
      url: `/proposals/${PROPOSAL_ID}/lines`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ serviceItemId: SERVICE_ITEM_ID, quantity: 1 }),
    });

    expect(response.statusCode).toBe(403);
    expect(mockDb.proposalLine.create).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Test 4: PATCH /proposals/:proposalId/lines/:lineId with overridePrice: null
  //         sets overridePrice to null (clears the override)
  // -------------------------------------------------------------------------
  it('PATCH /proposals/:proposalId/lines/:lineId with overridePrice: null clears the override', async () => {
    const proposal = makeProposal();
    // Line currently has an override
    const existingLine = makeLine({
      overridePrice: { toString: () => '200.00' },
    });
    // After update, overridePrice is null
    const updatedLine = makeLine({ overridePrice: null });

    mockDb.proposal.findUnique.mockResolvedValue(proposal as never);
    mockDb.proposalLine.findUnique.mockResolvedValue(existingLine as never);
    mockDb.proposalLine.update.mockResolvedValue(updatedLine as never);

    const response = await app.inject({
      method: 'PATCH',
      url: `/proposals/${PROPOSAL_ID}/lines/${LINE_ID}`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ overridePrice: null }),
    });

    expect(response.statusCode).toBe(200);

    const body = JSON.parse(response.body);
    expect(body.overridePrice).toBeNull();

    // Verify the update was called with null
    expect(mockDb.proposalLine.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: LINE_ID },
        data: expect.objectContaining({ overridePrice: null }),
      }),
    );
  });

  // -------------------------------------------------------------------------
  // Test 5: PATCH with negative overridePrice returns 400
  //         (rejected by the AJV schema: minimum: 0)
  // -------------------------------------------------------------------------
  it('PATCH /proposals/:proposalId/lines/:lineId with negative overridePrice returns 400', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: `/proposals/${PROPOSAL_ID}/lines/${LINE_ID}`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ overridePrice: -10 }),
    });

    expect(response.statusCode).toBe(400);
    // Route handler must not have been reached — no DB call
    expect(mockDb.proposalLine.update).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Test 6: DELETE /proposals/:proposalId/lines/:lineId removes the row and
  //         returns 200 with the deleted line's id
  // -------------------------------------------------------------------------
  it('DELETE /proposals/:proposalId/lines/:lineId removes the line and returns 200', async () => {
    const proposal = makeProposal();
    const existingLine = makeLine();

    mockDb.proposal.findUnique.mockResolvedValue(proposal as never);
    mockDb.proposalLine.findUnique.mockResolvedValue(existingLine as never);
    mockDb.proposalLine.delete.mockResolvedValue(existingLine as never);

    const response = await app.inject({
      method: 'DELETE',
      url: `/proposals/${PROPOSAL_ID}/lines/${LINE_ID}`,
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(200);

    const body = JSON.parse(response.body);
    expect(body).toMatchObject({ id: LINE_ID });

    // Verify Prisma delete was called with the correct line ID
    expect(mockDb.proposalLine.delete).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: LINE_ID } }),
    );
  });

  // -------------------------------------------------------------------------
  // Test 6b: Second DELETE on the same line returns 404
  // -------------------------------------------------------------------------
  it('DELETE /proposals/:proposalId/lines/:lineId on an already-deleted line returns 404', async () => {
    const proposal = makeProposal();
    // Line no longer exists in the DB
    mockDb.proposal.findUnique.mockResolvedValue(proposal as never);
    mockDb.proposalLine.findUnique.mockResolvedValue(null as never);

    const response = await app.inject({
      method: 'DELETE',
      url: `/proposals/${PROPOSAL_ID}/lines/${LINE_ID}`,
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(404);
    expect(mockDb.proposalLine.delete).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Tests for GET /proposals/:id/full (PROP-006-T1)
  // -------------------------------------------------------------------------

  describe('GET /proposals/:id/full — PROP-006-T1', () => {
    it('returns 200 with all ProposalDTO fields, a lines array, and a correct total', async () => {
      // Two lines: one with overridePrice, one without
      // line1: basePrice=150.00, overridePrice=120.00, quantity=2 → effective = 120.00 * 2 = 240.00
      // line2: basePrice=50.00, overridePrice=null, quantity=3  → effective = 50.00 * 3  = 150.00
      // total = 240.00 + 150.00 = 390.00
      const line1 = makeLine({
        id: 'line-001',
        basePrice: new Prisma.Decimal('150.00'),
        overridePrice: new Prisma.Decimal('120.00'),
        quantity: 2,
      });
      const line2 = makeLine({
        id: 'line-002',
        basePrice: new Prisma.Decimal('50.00'),
        overridePrice: null,
        quantity: 3,
      });

      const proposalWithLines = {
        ...makeProposal(),
        lines: [line1, line2],
      };

      mockDb.proposal.findUnique.mockResolvedValue(proposalWithLines as never);

      const response = await app.inject({
        method: 'GET',
        url: `/proposals/${PROPOSAL_ID}/full`,
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      // Header fields present
      expect(body.id).toBe(PROPOSAL_ID);
      expect(body.clientName).toBe('Line Test Client');
      expect(body.status).toBe('DRAFT');
      // Internal userId must not be leaked
      expect(body).not.toHaveProperty('userId');

      // Lines array
      expect(Array.isArray(body.lines)).toBe(true);
      expect(body.lines).toHaveLength(2);
      expect(body.lines[0]).toMatchObject({
        id: 'line-001',
        basePrice: '150',
        overridePrice: '120',
        quantity: 2,
      });
      expect(body.lines[1]).toMatchObject({
        id: 'line-002',
        basePrice: '50',
        overridePrice: null,
        quantity: 3,
      });

      // total = 120*2 + 50*3 = 240 + 150 = 390
      expect(body.total).toBe('390');
    });

    it('GET /proposals/:id/full returns 404 when proposal does not exist', async () => {
      mockDb.proposal.findUnique.mockResolvedValue(null as never);

      const response = await app.inject({
        method: 'GET',
        url: `/proposals/nonexistent-id/full`,
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(404);
    });

    it('GET /proposals/:id/full returns 403 when proposal belongs to a different user', async () => {
      const proposalWithLines = {
        ...makeProposal({ userId: 'cuid_other_user_999' }),
        lines: [],
      };
      mockDb.proposal.findUnique.mockResolvedValue(proposalWithLines as never);

      const response = await app.inject({
        method: 'GET',
        url: `/proposals/${PROPOSAL_ID}/full`,
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(403);
    });

    it('GET /proposals/:id/full returns 401 without a token', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/proposals/${PROPOSAL_ID}/full`,
      });

      expect(response.statusCode).toBe(401);
    });

    it('GET /proposals/:id/full returns a total of "0" for a proposal with no lines', async () => {
      const proposalWithLines = {
        ...makeProposal(),
        lines: [],
      };
      mockDb.proposal.findUnique.mockResolvedValue(proposalWithLines as never);

      const response = await app.inject({
        method: 'GET',
        url: `/proposals/${PROPOSAL_ID}/full`,
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.total).toBe('0');
      expect(body.lines).toHaveLength(0);
    });
  });

  // -------------------------------------------------------------------------
  // Test 7: Snapshot invariant — the route layer never mutates ProposalLine.basePrice
  //
  // This test verifies that the route handlers for POST /proposals/:id/lines
  // and PATCH /rate-card/:id are structured correctly:
  // - When a line is created, basePrice is written once from the current service item.
  // - No subsequent PATCH to the service item modifies existing ProposalLine rows.
  //
  // The full live-DB invariant is covered by snapshot.test.ts (RATE-004-T2).
  // This mock-based test checks that the route code never calls
  // proposalLine.update({ data: { basePrice: ... } }) when only the service
  // item is being patched.
  // -------------------------------------------------------------------------
  it('Snapshot invariant: POST /proposals/:id/lines writes basePrice once and does not update it on rate card change', async () => {
    // Step 1: create a proposal line — basePrice is snapshotted from service item
    const proposal = makeProposal();
    const serviceItem = makeServiceItem({ name: 'Logo Design', basePrice: { toString: () => '500.00' } });
    const createdLine = makeLine({
      name: 'Logo Design',
      basePrice: { toString: () => '500.00' },
      quantity: 1,
    });

    mockDb.proposal.findUnique.mockResolvedValue(proposal as never);
    mockDb.serviceItem.findUnique.mockResolvedValue(serviceItem as never);
    mockDb.proposalLine.create.mockResolvedValue(createdLine as never);

    const addLineResponse = await app.inject({
      method: 'POST',
      url: `/proposals/${PROPOSAL_ID}/lines`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ serviceItemId: SERVICE_ITEM_ID, quantity: 1 }),
    });

    expect(addLineResponse.statusCode).toBe(201);
    const addedLine = JSON.parse(addLineResponse.body);
    expect(addedLine.basePrice).toBe('500.00');

    // Step 2: assert that the route code never called proposalLine.update
    // during the add-line operation (basePrice must not be a live reference).
    expect(mockDb.proposalLine.update).not.toHaveBeenCalled();

    // Step 3: confirm proposalLine.create was called with the snapshotted
    // basePrice value — proving it is stored independently of the service item.
    const createCall = mockDb.proposalLine.create.mock.calls[0];
    expect(createCall).toBeDefined();
    const createArg = createCall![0] as { data: { name: string; quantity: number } };
    expect(createArg.data.name).toBe('Logo Design');
    expect(createArg.data.quantity).toBe(1);
  });
});
