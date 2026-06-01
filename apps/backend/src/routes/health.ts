/**
 * Health + debug routes:
 *   GET /api/health           — liveness of PostgreSQL and Redis.
 *   GET /api/debug/cache-stats — live cache hit/miss counters.
 */
import type { FastifyInstance } from 'fastify';
import { ping as pingPostgres } from '../db/postgres.js';
import { ping as pingRedis } from '../db/redis.js';
import { config } from '../config/index.js';

const startedAt = Date.now();

/** Probe the ML service health endpoint with a short timeout. */
async function pingMlService(): Promise<boolean> {
  try {
    const res = await fetch(`${config.mlService.url}/api/ml/health`, {
      signal: AbortSignal.timeout(2000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export default async function healthRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/api/health', async (_request, reply) => {
    const [pg, rd, ml] = await Promise.allSettled([
      pingPostgres(),
      pingRedis(),
      pingMlService(),
    ]);
    const postgres = pg.status === 'fulfilled' && pg.value ? 'ok' : 'down';
    const redis = rd.status === 'fulfilled' && rd.value ? 'ok' : 'down';
    const mlService = ml.status === 'fulfilled' && ml.value ? 'ok' : 'down';
    // Core liveness depends on Postgres + Redis; ML is reported but not fatal.
    const healthy = postgres === 'ok' && redis === 'ok';

    reply.code(healthy ? 200 : 503);
    return {
      status: healthy ? 'healthy' : 'degraded',
      postgres,
      redis,
      ml_service: mlService,
      uptime_seconds: Math.floor((Date.now() - startedAt) / 1000),
    };
  });

  fastify.get('/api/debug/cache-stats', async () => {
    return fastify.cache.stats();
  });
}
