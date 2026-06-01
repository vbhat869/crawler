/**
 * Fastify application entry point. Wires plugins, request-id propagation,
 * caching, rate limiting, the standard error envelope, and all routes.
 */
import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import compress from '@fastify/compress';

import { config } from './config/index.js';
import { redis, closeRedis } from './db/redis.js';
import { closePool } from './db/postgres.js';
import { createCache } from './middleware/cache.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { toErrorResponse } from './utils/errors.js';

import healthRoutes from './routes/health.js';
import productRoutes from './routes/products.js';
import compareRoutes from './routes/compare.js';
import priceHistoryRoutes from './routes/priceHistory.js';
import competitiveIntelRoutes from './routes/competitiveIntel.js';
import crawlRoutes from './routes/crawl.js';
import streamRoutes from './routes/stream.js';
import enrichRoutes from './routes/enrich.js';
import dedupRoutes from './routes/dedup.js';

const REQUEST_ID_HEADER = 'x-request-id';

/** Build a configured Fastify instance (exported for tests). */
export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: config.env === 'test' ? 'silent' : 'info',
      transport:
        config.env === 'development'
          ? { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } }
          : undefined,
    },
    // Honour an inbound request id (e.g. from a gateway) or mint a fresh uuid.
    genReqId: (req) => {
      const header = req.headers[REQUEST_ID_HEADER];
      if (typeof header === 'string') return header;
      if (Array.isArray(header) && header[0]) return header[0];
      return randomUUID();
    },
    trustProxy: true,
  });

  await app.register(cors, { origin: true, exposedHeaders: ['X-Request-ID', 'X-Cache'] });
  await app.register(compress, { global: true, encodings: ['gzip', 'deflate'] });

  // Make caching available to every route as `fastify.cache`.
  app.decorate('cache', createCache(redis));

  // Expose the request id on the request object and echo it on every response.
  app.addHook('onRequest', async (request, reply) => {
    request.requestId = request.id;
    reply.header('X-Request-ID', request.id);
  });

  // Sliding-window rate limiter (skips SSE internally).
  app.addHook('onRequest', createRateLimiter(redis));

  // Standardised error envelope. Never leaks stack traces.
  app.setErrorHandler((err, request, reply) => {
    const { statusCode, body } = toErrorResponse(err, request.id);
    if (statusCode >= 500) request.log.error({ err }, 'unhandled error');
    reply.code(statusCode).send(body);
  });

  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: `Route ${request.method} ${request.url} not found`,
        request_id: request.id,
      },
    });
  });

  await app.register(healthRoutes);
  await app.register(productRoutes);
  await app.register(compareRoutes);
  await app.register(priceHistoryRoutes);
  await app.register(competitiveIntelRoutes);
  await app.register(crawlRoutes);
  await app.register(streamRoutes);
  await app.register(enrichRoutes);
  await app.register(dedupRoutes);

  return app;
}

/** Start the server (skipped when imported by tests). */
async function start(): Promise<void> {
  const app = await buildApp();
  try {
    await app.listen({ port: config.port, host: config.host });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }

  // NOTE: Job processing now lives in the dedicated `crawler` service
  // (apps-style Playwright crawler). The backend only enqueues jobs via
  // POST /api/crawl/trigger; the crawler polls crawl_jobs and executes them.

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info(`${signal} received, shutting down`);
    await app.close();
    await Promise.allSettled([closeRedis(), closePool()]);
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

// Only auto-start when run directly (not when imported in tests).
const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isMain) void start();
