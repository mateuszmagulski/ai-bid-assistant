import type { User } from '@prisma/client';
import { db } from '../db.js';

/**
 * Resolves a Clerk user ID to an internal User record.
 *
 * Uses an upsert so the operation is idempotent — calling this function
 * multiple times with the same clerkId always returns the same User row.
 * This prevents duplicate-user race conditions on first sign-in.
 */
export async function getOrCreateUser(clerkId: string): Promise<User> {
  return db.user.upsert({
    where: { clerkId },
    update: {},
    create: { clerkId },
  });
}
