/**
 * HIST-001-T3 — Integration tests for GET /proposals
 *
 * Six test cases per spec:
 * 1. Returns 200 with an empty array for a user with no proposals.
 * 2. Returns proposals sorted by date descending.
 * 3. The total for a proposal with two lines (base prices 100 and 200,
 *    quantities 1 and 2) equals "500.00" (100*1 + 200*2).
 * 4. A line with overridePrice: 150 contributes 150 (not basePrice) to total.
 * 5. Unauthenticated request returns 401.
 * 6. Only proposals belonging to the authenticated user are returned.
 *
 * Uses Fastify inject (no real HTTP), mocks @clerk/backend verifyToken to
 * control auth, and mocks the Prisma db module to avoid a live database.
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import Fastify from 'fastify';
import { Prisma } from '@prisma/client';

// ---------------------------------------------------------------------------
// Mock @clerk/backend BEFORE any imports that pull it in
// ---------------------------------------------------------------------------
jest.mock('@clerk/backend', () => ({
  verifyToken: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Mock puppeteer-dependent modules BEFORE any imports pull them in.
// proposals.ts imports browser.ts and proposal-html.ts which are not needed
// for GET /proposals tests. Mocking them avoids ESM-in-Jest issues with
// the puppeteer package.
// ---------------------------------------------------------------------------
jest.mock('../lib/browser', () => ({
  getBrowser: jest.fn(),
}));

jest.mock('../lib/proposal-html', () => ({
  renderProposalHtml: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Mock the Prisma db module BEFORE it is imported by route/helper modules.
// proposal.findMany is needed by GET /proposals.
// ---------------------------------------------------------------------------
jest.mock('../db', () => ({
  db: {
    user: {
      upsert: jest.fn(),
    },
    proposal: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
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
    findMany: jest.MockedFunction<() => Promise<unknown>>;
    update: jest.MockedFunction<() => Promise<unknown>>;
  };
};

// ---------------------------------------------------------------------------
// Test data constants
// ---------------------------------------------------------------------------
const CLERK_USER_A = 'user_clerk_hist001_a';
const CLERK_USER_B = 'user_clerk_hist001_b';
const INTERNAL_USER_A = 'cuid_hist001_user_a';
const INTERNAL_USER_B = 'cuid_hist001_user_b';

const mockUserA = { id: INTERNAL_USER_A, clerkId: CLERK_USER_A };
const mockUserB = { id: INTERNAL_USER_B, clerkId: CLERK_USER_B };

// ---------------------------------------------------------------------------
// Helper: build a mock proposal row as returned by db.proposal.findMany.
// lines must carry objects with .toNumber() (Prisma Decimal-like).
// ---------------------------------------------------------------------------
function makeProposalRow(overrides: {
  id?: string;
  userId?: string;
  clientName?: string;
  date?: Date;
  status?: string;
  lines?: Array<{
    basePrice: { toNumber(): number };
    overridePrice: { toNumber(): number } | null;
    quantity: number;
  }>;
} = {}) {
  return {
    id: 'cuid_hist001_prop_default',
    userId: INTERNAL_USER_A,
    clientName: 'Default Client',
    date: new Date('2026-07-01T00:00:00.000Z'),
    status: 'DRAFT',
    createdAt: new Date('2026-06-01T12:00:00.000Z'),
    lines: [],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Build a fresh Fastify test app for each test.
// Mirror production AJV options from main.ts.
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

describe('GET /proposals — HIST-001-T3', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    // resetAllMocks clears mock.calls and resets all implementations,
    // preventing return values leaking between tests.
    jest.resetAllMocks();
    // Default: authenticated as user A
    mockVerifyToken.mockResolvedValue({ sub: CLERK_USER_A } as never);
    mockDb.user.upsert.mockResolvedValue(mockUserA as never);
    app = await buildApp();
  });

  // -------------------------------------------------------------------------
  // Test 1: Returns 200 with empty array for a user with no proposals
  // -------------------------------------------------------------------------
  it('returns 200 with an empty array when the user has no proposals', async () => {
    mockDb.proposal.findMany.mockResolvedValue([] as never);

    const response = await app.inject({
      method: 'GET',
      url: '/proposals',
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual([]);
  });

  // -------------------------------------------------------------------------
  // Test 2: Returns proposals sorted by date descending
  //
  // The route passes orderBy: { date: 'desc' } to Prisma, so we mock
  // findMany to return proposals already in the correct order and assert
  // the response preserves that order.
  // -------------------------------------------------------------------------
  it('returns proposals in the order returned by Prisma (date descending)', async () => {
    const newer = makeProposalRow({
      id: 'cuid_hist001_prop_newer',
      clientName: 'Newer Client',
      date: new Date('2026-08-01T00:00:00.000Z'),
      lines: [],
    });
    const older = makeProposalRow({
      id: 'cuid_hist001_prop_older',
      clientName: 'Older Client',
      date: new Date('2026-06-01T00:00:00.000Z'),
      lines: [],
    });

    // Simulate the DB returning newest first
    mockDb.proposal.findMany.mockResolvedValue([newer, older] as never);

    const response = await app.inject({
      method: 'GET',
      url: '/proposals',
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as Array<{ id: string; date: string }>;

    expect(body).toHaveLength(2);
    expect(body[0].id).toBe('cuid_hist001_prop_newer');
    expect(body[1].id).toBe('cuid_hist001_prop_older');

    // The newer proposal must appear before the older one (dates in desc order)
    expect(new Date(body[0].date) > new Date(body[1].date)).toBe(true);

    // Verify Prisma was called with the correct sort order
    expect(mockDb.proposal.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { date: 'desc' } }),
    );
  });

  // -------------------------------------------------------------------------
  // Test 3: Total for a proposal with two lines (base prices 100 and 200,
  //         quantities 1 and 2) equals "500.00"
  //         100*1 + 200*2 = 100 + 400 = 500.00
  // -------------------------------------------------------------------------
  it('computes total as "500.00" for two lines with base prices 100×1 and 200×2', async () => {
    const proposal = makeProposalRow({
      id: 'cuid_hist001_prop_total',
      clientName: 'Total Test Client',
      lines: [
        {
          basePrice: new Prisma.Decimal('100'),
          overridePrice: null,
          quantity: 1,
        },
        {
          basePrice: new Prisma.Decimal('200'),
          overridePrice: null,
          quantity: 2,
        },
      ],
    });

    mockDb.proposal.findMany.mockResolvedValue([proposal] as never);

    const response = await app.inject({
      method: 'GET',
      url: '/proposals',
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as Array<{ id: string; total: string }>;

    expect(body).toHaveLength(1);
    expect(body[0].total).toBe('500.00');
  });

  // -------------------------------------------------------------------------
  // Test 4: A line with overridePrice: 150 contributes 150 to the total
  //         (not basePrice), so a line with basePrice=300, overridePrice=150,
  //         quantity=1 contributes 150 — not 300.
  // -------------------------------------------------------------------------
  it('uses overridePrice instead of basePrice when overridePrice is set', async () => {
    const proposal = makeProposalRow({
      id: 'cuid_hist001_prop_override',
      clientName: 'Override Test Client',
      lines: [
        {
          basePrice: new Prisma.Decimal('300'),
          overridePrice: new Prisma.Decimal('150'),
          quantity: 1,
        },
      ],
    });

    mockDb.proposal.findMany.mockResolvedValue([proposal] as never);

    const response = await app.inject({
      method: 'GET',
      url: '/proposals',
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as Array<{ total: string }>;

    expect(body).toHaveLength(1);
    // Must be 150.00 (overridePrice * qty), not 300.00 (basePrice * qty)
    expect(body[0].total).toBe('150.00');
  });

  // -------------------------------------------------------------------------
  // Test 5: Unauthenticated request returns 401
  // -------------------------------------------------------------------------
  it('returns 401 for an unauthenticated request', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/proposals',
      // No Authorization header
    });

    expect(response.statusCode).toBe(401);
    // DB must never be reached
    expect(mockDb.proposal.findMany).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Test 6: Only proposals belonging to the authenticated user are returned
  //
  // We create proposals for user A and user B. GET /proposals for user A
  // must only return user A's proposals, and vice versa. The route passes
  // where: { userId: user.id } to Prisma so we verify the filter call.
  // -------------------------------------------------------------------------
  it('returns only proposals belonging to the authenticated user', async () => {
    const propA1 = makeProposalRow({
      id: 'cuid_hist001_prop_a1',
      userId: INTERNAL_USER_A,
      clientName: 'Client A1',
    });
    const propA2 = makeProposalRow({
      id: 'cuid_hist001_prop_a2',
      userId: INTERNAL_USER_A,
      clientName: 'Client A2',
    });

    // --- Request as user A ---
    mockVerifyToken.mockResolvedValue({ sub: CLERK_USER_A } as never);
    mockDb.user.upsert.mockResolvedValue(mockUserA as never);
    // Prisma returns only user A's proposals when filtered
    mockDb.proposal.findMany.mockResolvedValue([propA1, propA2] as never);

    const responseA = await app.inject({
      method: 'GET',
      url: '/proposals',
      headers: { authorization: 'Bearer token-for-user-a' },
    });

    expect(responseA.statusCode).toBe(200);
    const bodyA = JSON.parse(responseA.body) as Array<{ id: string }>;
    expect(bodyA).toHaveLength(2);
    expect(bodyA.map((p) => p.id)).toEqual(['cuid_hist001_prop_a1', 'cuid_hist001_prop_a2']);

    // Verify the Prisma call was scoped to user A's internal ID
    expect(mockDb.proposal.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: INTERNAL_USER_A },
      }),
    );

    // Reset mocks for the user B request
    jest.resetAllMocks();
    mockVerifyToken.mockResolvedValue({ sub: CLERK_USER_B } as never);
    mockDb.user.upsert.mockResolvedValue(mockUserB as never);

    const propB1 = makeProposalRow({
      id: 'cuid_hist001_prop_b1',
      userId: INTERNAL_USER_B,
      clientName: 'Client B1',
    });

    // Prisma returns only user B's proposal when filtered
    mockDb.proposal.findMany.mockResolvedValue([propB1] as never);

    const responseB = await app.inject({
      method: 'GET',
      url: '/proposals',
      headers: { authorization: 'Bearer token-for-user-b' },
    });

    expect(responseB.statusCode).toBe(200);
    const bodyB = JSON.parse(responseB.body) as Array<{ id: string }>;
    expect(bodyB).toHaveLength(1);
    expect(bodyB[0].id).toBe('cuid_hist001_prop_b1');

    // Verify the Prisma call was scoped to user B's internal ID
    expect(mockDb.proposal.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: INTERNAL_USER_B },
      }),
    );
  });
});
