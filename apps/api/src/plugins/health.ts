import fp from 'fastify-plugin';
import { FastifyInstance } from 'fastify';

export default fp(async function healthPlugin(fastify: FastifyInstance) {
  fastify.get('/health', async (_request, reply) => {
    return reply.status(200).send({ status: 'ok' });
  });
});
