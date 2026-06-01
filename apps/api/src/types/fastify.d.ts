import 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    /**
     * Clerk user ID extracted from the verified JWT.
     * Populated by the `clerk-auth` plugin for every non-public route.
     */
    clerkUserId: string;
  }
}
