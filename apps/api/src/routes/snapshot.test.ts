/**
 * RATE-004-T2 — Snapshot invariant integration test
 *
 * Validates ADR-005: editing a ServiceItem via PATCH /rate-card/:id must not
 * affect the basePrice of any existing ProposalLine that was created by
 * copying that price at proposal-line insertion time.
 *
 * This test uses a REAL database (no Prisma mocking) to exercise the actual
 * persistence layer. Only @clerk/backend is mocked to avoid needing valid JWTs.
 */

import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import Fastify from 'fastify';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Prisma } from '@prisma/client';

// ---------------------------------------------------------------------------
// Mock @clerk/backend before any imports that pull it in
// ---------------------------------------------------------------------------
jest.mock('@clerk/backend', () => ({
  verifyToken: jest.fn(),
}));

import { verifyToken } from '@clerk/backend';
import clerkAuthPlugin from '../plugins/clerk-auth';
import rateCardPlugin from '../routes/rate-card';

// ---------------------------------------------------------------------------
// Typed mock helpers
// ---------------------------------------------------------------------------
const mockVerifyToken = verifyToken as jest.MockedFunction<typeof verifyToken>;

// ---------------------------------------------------------------------------
// Real Prisma client pointed at the live database
// ---------------------------------------------------------------------------
const adapter = new PrismaPg({
  connectionString:
    process.env['DATABASE_URL'] ??
    'postgresql://postgres:example@localhost:5432/ai_bid_dev',
});
const testDb = new PrismaClient({ adapter });

// ---------------------------------------------------------------------------
// Build a fresh Fastify test app
// ---------------------------------------------------------------------------
async function buildApp() {
  const app = Fastify({ logger: false });
  app.register(clerkAuthPlugin);
  app.register(rateCardPlugin);
  await app.ready();
  return app;
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------
describe('ADR-005 snapshot invariant — PATCH /rate-card/:id does not mutate ProposalLine.basePrice', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  // IDs for cleanup
  let userId: string;
  let serviceItemId: string;
  let proposalId: string;
  let proposalLineId: string;

  const CLERK_USER_ID = 'clerk_snapshot_test_001';

  beforeAll(async () => {
    // Wire up mock auth: any Bearer token resolves to our test clerk user
    mockVerifyToken.mockResolvedValue({ sub: CLERK_USER_ID } as never);

    app = await buildApp();

    // ------------------------------------------------------------------
    // Step 1: Ensure a User row exists for our test clerk ID
    // ------------------------------------------------------------------
    const user = await testDb.user.upsert({
      where: { clerkId: CLERK_USER_ID },
      update: {},
      create: { clerkId: CLERK_USER_ID },
    });
    userId = user.id;

    // ------------------------------------------------------------------
    // Step 2: Create a ServiceItem with basePrice: 100
    // ------------------------------------------------------------------
    const serviceItem = await testDb.serviceItem.create({
      data: {
        userId,
        name: 'Snapshot Test Service',
        basePrice: new Prisma.Decimal(100),
        active: true,
      },
    });
    serviceItemId = serviceItem.id;

    // ------------------------------------------------------------------
    // Step 3: Create a Proposal owned by the same user
    // ------------------------------------------------------------------
    const proposal = await testDb.proposal.create({
      data: {
        userId,
        clientName: 'Snapshot Test Client',
        date: new Date('2026-06-01'),
        status: 'DRAFT',
      },
    });
    proposalId = proposal.id;

    // ------------------------------------------------------------------
    // Step 4: Insert a ProposalLine that snapshots basePrice: 100
    // (simulates PROP-003 copy-at-insertion logic per ADR-005)
    // ------------------------------------------------------------------
    const proposalLine = await testDb.proposalLine.create({
      data: {
        proposalId,
        serviceItemId,
        name: 'Snapshot Test Service',
        basePrice: new Prisma.Decimal(100),
        quantity: 1,
      },
    });
    proposalLineId = proposalLine.id;
  });

  afterAll(async () => {
    // Cleanup in reverse dependency order
    if (proposalId) {
      await testDb.proposalLine.deleteMany({ where: { proposalId } });
      await testDb.proposal.delete({ where: { id: proposalId } }).catch(() => undefined);
    }
    if (serviceItemId) {
      await testDb.serviceItem.delete({ where: { id: serviceItemId } }).catch(() => undefined);
    }
    if (userId) {
      await testDb.user.delete({ where: { id: userId } }).catch(() => undefined);
    }
    await testDb.$disconnect();
  });

  it('PATCH /rate-card/:id updates ServiceItem.basePrice to 200 but leaves ProposalLine.basePrice at 100', async () => {
    // ------------------------------------------------------------------
    // Act: call PATCH /rate-card/:id to update basePrice to 200
    // ------------------------------------------------------------------
    const response = await app.inject({
      method: 'PATCH',
      url: `/rate-card/${serviceItemId}`,
      headers: {
        authorization: 'Bearer valid-test-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ basePrice: 200 }),
    });

    // ------------------------------------------------------------------
    // Assert: the API returns the updated ServiceItem with basePrice 200
    // ------------------------------------------------------------------
    expect(response.statusCode).toBe(200);
    const updatedItem = JSON.parse(response.body);
    expect(updatedItem.basePrice).toBe('200');

    // ------------------------------------------------------------------
    // Assert: the ServiceItem row in the DB now has basePrice 200
    // ------------------------------------------------------------------
    const serviceItemFromDb = await testDb.serviceItem.findUnique({
      where: { id: serviceItemId },
    });
    expect(serviceItemFromDb).not.toBeNull();
    expect(serviceItemFromDb!.basePrice.toString()).toBe('200');

    // ------------------------------------------------------------------
    // Assert (core invariant): the ProposalLine.basePrice is still 100
    // ------------------------------------------------------------------
    const proposalLineFromDb = await testDb.proposalLine.findUnique({
      where: { id: proposalLineId },
    });
    expect(proposalLineFromDb).not.toBeNull();
    expect(proposalLineFromDb!.basePrice.toString()).toBe('100');
  });
});
