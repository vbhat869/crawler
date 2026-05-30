/**
 * Health + debug routes:
 *   GET /api/health           — liveness of PostgreSQL and Redis.
 *   GET /api/debug/cache-stats — live cache hit/miss counters.
 */
import { ping as pingPostgres } from '../db/postgres.js';
import { ping as pingRedis } from '../db/redis.js';

const startedAt = Date.now();

/** @param {import('fastify').FastifyInstance} fastify */
export default async function healthRoutes(fastify) {
  fastify.get('/api/health', async (request, reply) => {
    const [pg, rd] = await Promise.allSettled([pingPostgres(), pingRedis()]);
    const postgres = pg.status === 'fulfilled' && pg.value ? 'ok' : 'down';
    const redis = rd.status === 'fulfilled' && rd.value ? 'ok' : 'down';
    const healthy = postgres === 'ok' && redis === 'ok';

    reply.code(healthy ? 200 : 503);
    return {
      status: healthy ? 'healthy' : 'degraded',
      postgres,
      redis,
      uptime_seconds: Math.floor((Date.now() - startedAt) / 1000),
    };
  });

  fastify.get('/api/debug/cache-stats', async () => {
    return fastify.cache.stats();
  });
}
