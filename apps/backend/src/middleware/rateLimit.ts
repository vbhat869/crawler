/**
 * Sliding-window rate limiter backed by a Redis sorted set per client IP.
 *
 * Each request adds a timestamped member to a ZSET; members older than the
 * window are trimmed, and the remaining cardinality is the request count in the
 * trailing window. This is more accurate than a fixed-window counter at bucket
 * boundaries.
 */
import type { Redis } from 'ioredis';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../config/index.js';
import { rateLimitError, AppError } from '../utils/errors.js';

const WINDOW_MS = config.rateLimit.windowSeconds * 1000;
const MAX_REQUESTS = config.rateLimit.maxRequests;

/** Returns a Fastify `onRequest` hook enforcing the sliding window. */
export function createRateLimiter(redis: Redis) {
  return async function rateLimitHook(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    // Skip SSE — long-lived connections should not count against the window.
    if (request.url.startsWith('/api/stream') || request.url.startsWith('/api/crawl/stream')) return;

    const ip = request.ip || 'unknown';
    const key = `ratelimit:${ip}`;
    const now = Date.now();
    const windowStart = now - WINDOW_MS;

    try {
      const pipeline = redis.multi();
      pipeline.zremrangebyscore(key, 0, windowStart);
      pipeline.zadd(key, now, `${now}-${Math.random()}`);
      pipeline.zcard(key);
      pipeline.pexpire(key, WINDOW_MS);
      const results = await pipeline.exec();

      // results[2] is [err, count] for the ZCARD command.
      const count = Number(results?.[2]?.[1] ?? 0);

      reply.header('X-RateLimit-Limit', String(MAX_REQUESTS));
      reply.header('X-RateLimit-Remaining', String(Math.max(0, MAX_REQUESTS - count)));

      if (count > MAX_REQUESTS) {
        reply.header('Retry-After', String(config.rateLimit.windowSeconds));
        throw rateLimitError();
      }
    } catch (err) {
      // If it's our rate-limit error, propagate; otherwise fail open (don't block
      // traffic just because Redis hiccuped).
      if (err instanceof AppError && err.code === 'RATE_LIMIT_EXCEEDED') throw err;
    }
  };
}
