/**
 * Redis clients. We keep a primary client for cache/counter operations and lazily
 * create duplicate connections for pub/sub (a subscriber connection cannot run
 * regular commands once subscribed).
 */
import Redis from 'ioredis';
import { config } from '../config/index.js';

export const redis = new Redis(config.redis.url, {
  maxRetriesPerRequest: 3,
  // Keep the prototype resilient: retry with capped backoff instead of crashing.
  retryStrategy: (times) => Math.min(times * 200, 2000),
});

redis.on('error', (err) => {
  // eslint-disable-next-line no-console
  console.error('Redis error', err.message);
});

/**
 * Create a fresh connection for pub/sub work (subscriber or publisher).
 * @returns {Redis}
 */
export function createRedisConnection() {
  return redis.duplicate();
}

/** Verify connectivity for the health check. */
export async function ping() {
  const pong = await redis.ping();
  return pong === 'PONG';
}

/** Gracefully close the primary connection on shutdown. */
export async function closeRedis() {
  await redis.quit();
}
