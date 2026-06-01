import fp from 'fastify-plugin';
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { verifyToken } from '@clerk/backend';

/** Routes that bypass JWT verification entirely. */
const PUBLIC_ROUTES: ReadonlySet<string> = new Set(['/health']);

export default fp(async function clerkAuthPlugin(fastify: FastifyInstance) {
  fastify.addHook(
    'onRequest',
    async (request: FastifyRequest, reply: FastifyReply) => {
      // Skip auth for explicitly public routes (e.g. the health endpoint).
      if (PUBLIC_ROUTES.has(request.url)) {
        return;
      }

      const authHeader = request.headers['authorization'];

      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ error: 'Unauthorized' });
      }

      const token = authHeader.slice(7); // strip "Bearer "

      try {
        const payload = await verifyToken(token, {
          secretKey: process.env.CLERK_SECRET_KEY,
        });
        request.clerkUserId = payload.sub;
      } catch {
        return reply.status(401).send({ error: 'Unauthorized' });
      }
    },
  );
});
