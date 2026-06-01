import { PrismaClient } from '@prisma/client';

// ---------------------------------------------------------------------------
// Prisma client singleton
//
// In development, the Node process restarts on every file change (hot-reload).
// Without this guard every restart would open a new connection pool, quickly
// exhausting the database connection limit.  We attach the single instance to
// `globalThis` so it survives module re-evaluation in the same process.
// In production `globalThis.__prisma` is never set because the server starts
// once and stays up, so we always use the freshly constructed client.
// ---------------------------------------------------------------------------

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

export const db: PrismaClient =
  globalThis.__prisma ?? new PrismaClient();

if (process.env['NODE_ENV'] !== 'production') {
  globalThis.__prisma = db;
}
