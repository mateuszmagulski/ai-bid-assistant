import fp from 'fastify-plugin';
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { verifyToken } from '@clerk/backend';

export default fp(async function clerkAuthPlugin(fastify: FastifyInstance) {
  fastify.addHook(
    'onRequest',
    async (request: FastifyRequest, reply: FastifyReply) => {
      const authHeader = request.headers['authorization'];

      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ error: 'Unauthorized' });
      }

      const token = authHeader.slice(7); // strip "Bearer "

      try {
        const payload = await verifyToken(token, {
          secretKey: process.env.CLERK_SECRET_KEY,
        });
        (request as FastifyRequest & { clerkUserId: string }).clerkUserId =
          payload.sub;
      } catch {
        return reply.status(401).send({ error: 'Unauthorized' });
      }
    },
  );
});
