/**
 * PROP-007-T4 — Integration test for PDF export (real Chromium, 15 s timeout)
 *
 * Strategy:
 * - Clerk and the Prisma db are mocked so no live server or database is needed.
 * - The browser module (getBrowser / closeBrowser) is NOT mocked; it launches
 *   a real Chromium process so the test verifies end-to-end PDF generation.
 * - The test timeout is set to 15 000 ms per the task spec.
 *
 * Test cases per PROP-007 acceptance criteria:
 * (1) POST /proposals/:id/export returns 200, Content-Type: application/pdf,
 *     and a non-empty PDF body for the authenticated owner.
 * (2) The response includes Content-Disposition with a meaningful filename.
 * (3) Unauthenticated request returns 401.
 * (4) Authenticated request for another user's proposal returns 403.
 * (5) Request for a non-existent proposal returns 404.
 * (6) PDF generation completes in under 5 000 ms for a proposal with 20 lines
 *     (performance guard — fails if the Chromium pool is broken).
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, jest } from '@jest/globals';
import Fastify from 'fastify';
import { Prisma } from '@prisma/client';

// ---------------------------------------------------------------------------
// Mock @clerk/backend before any imports that pull it in.
// ---------------------------------------------------------------------------
jest.mock('@clerk/backend', () => ({
  verifyToken: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Mock the Prisma db module — we don't need a live DB for these tests.
// ---------------------------------------------------------------------------
jest.mock('../db', () => ({
  db: {
    user: {
      upsert: jest.fn(),
    },
    proposal: {
      findUnique: jest.fn(),
    },
    $disconnect: jest.fn(),
  },
}));

import { verifyToken } from '@clerk/backend';
import { db } from '../db';
import clerkAuthPlugin from '../plugins/clerk-auth';
import proposalsPlugin from '../routes/proposals';
import { closeBrowser } from '../lib/browser';

// ---------------------------------------------------------------------------
// Typed mock helpers
// ---------------------------------------------------------------------------
const mockVerifyToken = verifyToken as jest.MockedFunction<typeof verifyToken>;
const mockDb = db as {
  user: { upsert: jest.MockedFunction<() => Promise<unknown>> };
  proposal: {
    findUnique: jest.MockedFunction<() => Promise<unknown>>;
  };
};

// ---------------------------------------------------------------------------
// Test data constants
// ---------------------------------------------------------------------------
const CLERK_USER_ID = 'user_pdf_export_001';
const INTERNAL_USER_ID = 'cuid_user_pdf_001';
const OTHER_USER_ID = 'cuid_user_other_999';
const PROPOSAL_ID = 'cuid_proposal_pdf_001';

const mockUser = { id: INTERNAL_USER_ID, clerkId: CLERK_USER_ID };

/** Build a minimal Prisma-shaped proposal row with an embedded lines array. */
function makeProposalWithLines(overrides: {
  userId?: string;
  clientName?: string;
  lineCount?: number;
} = {}) {
  const {
    userId = INTERNAL_USER_ID,
    clientName = 'Test Client Ltd.',
    lineCount = 3,
  } = overrides;

  const lines = Array.from({ length: lineCount }, (_, i) => ({
    id: `line-${i + 1}`,
    proposalId: PROPOSAL_ID,
    serviceItemId: `service-${i + 1}`,
    name: `Service ${i + 1}`,
    basePrice: new Prisma.Decimal('100.00'),
    overridePrice: i % 2 === 0 ? new Prisma.Decimal('80.00') : null,
    quantity: i + 1,
  }));

  return {
    id: PROPOSAL_ID,
    userId,
    clientName,
    date: new Date('2026-07-01T00:00:00.000Z'),
    description: 'Test proposal for PDF generation.',
    status: 'DRAFT',
    createdAt: new Date('2026-06-01T12:00:00.000Z'),
    lines,
  };
}

// ---------------------------------------------------------------------------
// Shared Fastify app — built once per describe block to keep a single warm
// Chromium browser across all PDF tests (matches the production pool pattern).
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

describe('PDF export route — PROP-007-T4', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  // Spin up one Fastify instance for the whole suite.
  // Chromium will be launched on the first PDF call and kept warm for the rest.
  beforeAll(async () => {
    app = await buildApp();
  });

  // Close the shared Puppeteer browser after all tests are done.
  afterAll(async () => {
    await app.close();
    await closeBrowser();
  });

  beforeEach(() => {
    jest.resetAllMocks();
    mockVerifyToken.mockResolvedValue({ sub: CLERK_USER_ID } as never);
    mockDb.user.upsert.mockResolvedValue(mockUser as never);
  });

  // -------------------------------------------------------------------------
  // Test 1: Happy path — owner gets a valid PDF response
  // -------------------------------------------------------------------------
  it(
    'returns 200 with Content-Type: application/pdf and a non-empty body',
    async () => {
      const proposal = makeProposalWithLines();
      mockDb.proposal.findUnique.mockResolvedValue(proposal as never);

      const response = await app.inject({
        method: 'POST',
        url: `/proposals/${PROPOSAL_ID}/export`,
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('application/pdf');
      // A valid PDF starts with the %PDF magic bytes
      expect(response.rawPayload.slice(0, 4).toString()).toBe('%PDF');
      expect(response.rawPayload.length).toBeGreaterThan(1000);
    },
    15_000,
  );

  // -------------------------------------------------------------------------
  // Test 2: Content-Disposition header includes a meaningful filename
  // -------------------------------------------------------------------------
  it(
    'includes a Content-Disposition header with a meaningful filename',
    async () => {
      const proposal = makeProposalWithLines({ clientName: 'Acme Corp' });
      mockDb.proposal.findUnique.mockResolvedValue(proposal as never);

      const response = await app.inject({
        method: 'POST',
        url: `/proposals/${PROPOSAL_ID}/export`,
        headers: { authorization: 'Bearer valid-token' },
      });

      expect(response.statusCode).toBe(200);
      const contentDisposition = response.headers['content-disposition'] as string;
      expect(contentDisposition).toMatch(/attachment/);
      expect(contentDisposition).toMatch(/proposal-.*\.pdf/);
    },
    15_000,
  );

  // -------------------------------------------------------------------------
  // Test 3: Unauthenticated request returns 401
  // -------------------------------------------------------------------------
  it('returns 401 for an unauthenticated request', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/proposals/${PROPOSAL_ID}/export`,
      // No Authorization header
    });

    expect(response.statusCode).toBe(401);
  });

  // -------------------------------------------------------------------------
  // Test 4: Request for another user's proposal returns 403
  // -------------------------------------------------------------------------
  it('returns 403 when the proposal belongs to a different user', async () => {
    const proposal = makeProposalWithLines({ userId: OTHER_USER_ID });
    mockDb.proposal.findUnique.mockResolvedValue(proposal as never);

    const response = await app.inject({
      method: 'POST',
      url: `/proposals/${PROPOSAL_ID}/export`,
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(403);
  });

  // -------------------------------------------------------------------------
  // Test 5: Non-existent proposal returns 404
  // -------------------------------------------------------------------------
  it('returns 404 for a non-existent proposal', async () => {
    mockDb.proposal.findUnique.mockResolvedValue(null as never);

    const response = await app.inject({
      method: 'POST',
      url: `/proposals/nonexistent-id/export`,
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(404);
  });

  // -------------------------------------------------------------------------
  // Test 6: Performance — 20-line proposal generates in under 5 000 ms
  // The first test warms Chromium, so by the time this runs the browser is
  // already open. The 5 s budget covers only the page + PDF render time.
  // -------------------------------------------------------------------------
  it(
    'generates a PDF in under 5 000 ms for a 20-line proposal',
    async () => {
      const proposal = makeProposalWithLines({ lineCount: 20 });
      mockDb.proposal.findUnique.mockResolvedValue(proposal as never);

      const start = Date.now();

      const response = await app.inject({
        method: 'POST',
        url: `/proposals/${PROPOSAL_ID}/export`,
        headers: { authorization: 'Bearer valid-token' },
      });

      const elapsed = Date.now() - start;

      expect(response.statusCode).toBe(200);
      expect(elapsed).toBeLessThan(5_000);
    },
    15_000,
  );
});
