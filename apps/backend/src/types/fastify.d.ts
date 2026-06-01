/** Module augmentation for the custom decorators we attach to Fastify. */
import 'fastify';
import type { Cache } from '../middleware/cache.js';

declare module 'fastify' {
  interface FastifyInstance {
    /** Redis-backed read-through cache (see middleware/cache.ts). */
    cache: Cache;
  }
  interface FastifyRequest {
    /** Per-request id echoed as the X-Request-ID header. */
    requestId: string;
  }
}
