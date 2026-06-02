/**
 * RATE-005-T5 — Integration tests for rate card API routes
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
// Mock the Prisma db module before it is imported by route/helper modules.
// All methods are jest.fn() so individual tests can set return values.
// ---------------------------------------------------------------------------
jest.mock('../db', () => ({
  db: {
    user: {
      upsert: jest.fn(),
    },
    serviceItem: {
      findMany: jest.fn(),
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
import rateCardPlugin from '../routes/rate-card';

// ---------------------------------------------------------------------------
// Typed mock helpers
// ---------------------------------------------------------------------------
const mockVerifyToken = verifyToken as jest.MockedFunction<typeof verifyToken>;
const mockDb = db as {
  user: { upsert: jest.MockedFunction<() => Promise<unknown>> };
  serviceItem: {
    findMany: jest.MockedFunction<() => Promise<unknown>>;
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
const ITEM_ID = 'cuid_item_001';
const OTHER_USER_ID = 'cuid_user_002';

/** A mock DB User record */
const mockUser = { id: INTERNAL_USER_ID, clerkId: CLERK_USER_ID };

/** A mock DB ServiceItem record (basePrice has a toString() as Decimal would) */
function makeItem(overrides: Partial<{
  id: string;
  userId: string;
  name: string;
  description: string | null;
  basePrice: { toString(): string };
  active: boolean;
  createdAt: Date;
}> = {}) {
  return {
    id: ITEM_ID,
    userId: INTERNAL_USER_ID,
    name: 'Web Design',
    description: 'Full website redesign',
    basePrice: { toString: () => '150.00' },
    active: true,
    createdAt: new Date('2026-06-01T12:00:00.000Z'),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Build a fresh Fastify test app for each test
// ---------------------------------------------------------------------------
async function buildApp() {
  const app = Fastify({ logger: false });
  app.register(clerkAuthPlugin);
  app.register(rateCardPlugin);
  await app.ready();
  return app;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Rate Card API routes', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    jest.clearAllMocks();

    // Default: verifyToken resolves with fixed clerkUserId
    mockVerifyToken.mockResolvedValue({ sub: CLERK_USER_ID } as never);

    // Default: user upsert resolves with mock user
    mockDb.user.upsert.mockResolvedValue(mockUser as never);

    app = await buildApp();
  });

  // -------------------------------------------------------------------------
  // Test 1: GET /rate-card returns 200 with empty array for new user
  // -------------------------------------------------------------------------
  it('GET /rate-card returns 200 with empty array for a new user', async () => {
    mockDb.serviceItem.findMany.mockResolvedValue([] as never);

    const response = await app.inject({
      method: 'GET',
      url: '/rate-card',
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual([]);
    expect(mockDb.user.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { clerkId: CLERK_USER_ID } }),
    );
  });

  // -------------------------------------------------------------------------
  // Test 2: POST /rate-card with valid payload returns 201 with correct shape
  // -------------------------------------------------------------------------
  it('POST /rate-card with valid payload returns 201 with correct shape', async () => {
    const createdItem = makeItem();
    mockDb.serviceItem.create.mockResolvedValue(createdItem as never);

    const response = await app.inject({
      method: 'POST',
      url: '/rate-card',
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ name: 'Web Design', basePrice: 150 }),
    });

    expect(response.statusCode).toBe(201);

    const body = JSON.parse(response.body);
    expect(body).toMatchObject({
      id: ITEM_ID,
      name: 'Web Design',
      basePrice: '150.00',
      active: true,
      createdAt: '2026-06-01T12:00:00.000Z',
    });
    // Internal fields must not be leaked
    expect(body).not.toHaveProperty('userId');
    expect(body).not.toHaveProperty('currency');
  });

  // -------------------------------------------------------------------------
  // Test 3: POST /rate-card with missing `name` returns 400
  // -------------------------------------------------------------------------
  it('POST /rate-card with missing name returns 400', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/rate-card',
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ basePrice: 150 }),
    });

    expect(response.statusCode).toBe(400);
    // Prisma should not have been called
    expect(mockDb.serviceItem.create).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Test 4: PATCH /rate-card/:id by wrong user returns 403
  // -------------------------------------------------------------------------
  it('PATCH /rate-card/:id by wrong user returns 403', async () => {
    // The item belongs to a different user
    const itemOwnedByOther = makeItem({ userId: OTHER_USER_ID });
    mockDb.serviceItem.findUnique.mockResolvedValue(itemOwnedByOther as never);

    const response = await app.inject({
      method: 'PATCH',
      url: `/rate-card/${ITEM_ID}`,
      headers: {
        authorization: 'Bearer valid-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ name: 'Hacked Name' }),
    });

    expect(response.statusCode).toBe(403);
    expect(mockDb.serviceItem.update).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Test 5: DELETE /rate-card/:id sets active: false and does not delete the row
  // -------------------------------------------------------------------------
  it('DELETE /rate-card/:id soft-deletes the item (active: false) without removing the row', async () => {
    const activeItem = makeItem({ active: true });
    const deactivatedItem = makeItem({ active: false });

    mockDb.serviceItem.findUnique.mockResolvedValue(activeItem as never);
    mockDb.serviceItem.update.mockResolvedValue(deactivatedItem as never);

    const response = await app.inject({
      method: 'DELETE',
      url: `/rate-card/${ITEM_ID}`,
      headers: { authorization: 'Bearer valid-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({ active: false });

    // update() called with active: false — not delete()
    expect(mockDb.serviceItem.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { active: false } }),
    );
  });

  // -------------------------------------------------------------------------
  // Test 6: Unauthenticated requests to all four routes return 401
  // -------------------------------------------------------------------------
  describe('Unauthenticated requests return 401', () => {
    it('GET /rate-card without token returns 401', async () => {
      const response = await app.inject({ method: 'GET', url: '/rate-card' });
      expect(response.statusCode).toBe(401);
    });

    it('POST /rate-card without token returns 401', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/rate-card',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Test', basePrice: 100 }),
      });
      expect(response.statusCode).toBe(401);
    });

    it('PATCH /rate-card/:id without token returns 401', async () => {
      const response = await app.inject({
        method: 'PATCH',
        url: `/rate-card/${ITEM_ID}`,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'New Name' }),
      });
      expect(response.statusCode).toBe(401);
    });

    it('DELETE /rate-card/:id without token returns 401', async () => {
      const response = await app.inject({
        method: 'DELETE',
        url: `/rate-card/${ITEM_ID}`,
      });
      expect(response.statusCode).toBe(401);
    });
  });
});
