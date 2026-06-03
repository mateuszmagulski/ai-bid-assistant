import Fastify from 'fastify';
import cors from '@fastify/cors';
import healthPlugin from './plugins/health.js';
import clerkAuthPlugin from './plugins/clerk-auth.js';
import rateCardPlugin from './routes/rate-card.js';
import proposalsPlugin from './routes/proposals.js';
import { db } from './db.js';
import { closeBrowser } from './lib/browser.js';

// --- Environment validation --------------------------------------------------
const REQUIRED_ENV_VARS = ['DATABASE_URL', 'CLERK_SECRET_KEY'] as const;

const fastify = Fastify({
  logger: {
    level: 'info',
  },
  ajv: {
    customOptions: {
      strict: true,
      allErrors: true,
      // Reject requests that contain properties not declared in the schema,
      // rather than silently stripping them. This enforces additionalProperties: false
      // as a hard validation error (400) instead of a silent coercion.
      removeAdditional: false,
      // Disable type coercion so that JSON null is never coerced to 0, false, or "".
      // Without this, AJV converts null → 0 for numeric fields with anyOf: [{type:'number'},{type:'null'}],
      // which breaks the PATCH /proposals/:proposalId/lines/:lineId override-clear behaviour.
      coerceTypes: false,
    },
  },
});

const missingVars = REQUIRED_ENV_VARS.filter((v) => !process.env[v]);

if (missingVars.length > 0) {
  fastify.log.fatal(
    { missingVars },
    `Missing required environment variables: ${missingVars.join(', ')}. Exiting.`,
  );
  process.exit(1);
}

// --- Port -------------------------------------------------------------------
const port = process.env.PORT ? Number(process.env.PORT) : 3001;

// --- CORS -------------------------------------------------------------------
// In development allow any localhost port so the Next.js dev server can run
// on whatever port it gets (3000, 3001, 3002, …). In production restrict to
// the explicit CORS_ORIGIN env var.
const corsOrigin =
  process.env.NODE_ENV === 'production'
    ? (process.env.CORS_ORIGIN ?? 'http://localhost:3000')
    : /^https?:\/\/localhost(:\d+)?$/;

// --- Plugins ----------------------------------------------------------------
// CORS must be registered first so preflight responses are handled before auth
fastify.register(cors, {
  origin: corsOrigin,
  methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
});
// clerk-auth must be registered before any protected route plugins
fastify.register(clerkAuthPlugin);
fastify.register(healthPlugin);
fastify.register(rateCardPlugin);
fastify.register(proposalsPlugin);

// --- Graceful shutdown ------------------------------------------------------
// Disconnect the Prisma connection pool and close the Puppeteer browser when
// the server closes so that the process can exit cleanly on SIGTERM
// (e.g. Railway graceful shutdown).
fastify.addHook('onClose', async () => {
  await db.$disconnect();
  await closeBrowser();
});

// --- Start ------------------------------------------------------------------
fastify.listen({ port, host: '0.0.0.0' }, (err) => {
  if (err) {
    fastify.log.error(err);
    process.exit(1);
  }
});
