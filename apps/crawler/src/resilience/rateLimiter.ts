/**
 * Per-domain rate limiter using a Redis sliding window. Enforces
 * `requestsPerMinute`; if the limit is hit, waits until the window frees up.
 */
import type { Redis } from 'ioredis';
import { logger } from '../utils/logger.js';

const WINDOW_MS = 60 * 1000;

function key(platform: string): string {
  return `ratelimit:${platform}`;
}

/**
 * Block until a request slot is available for the platform, then reserve it.
 * Uses a sorted set of request timestamps trimmed to the last 60s.
 */
export async function acquireSlot(
  redis: Redis,
  platform: string,
  requestsPerMinute: number,
): Promise<void> {
  // Guard against runaway waits.
  for (let i = 0; i < 20; i++) {
    const now = Date.now();
    await redis.zremrangebyscore(key(platform), 0, now - WINDOW_MS);
    const count = await redis.zcard(key(platform));

    if (count < requestsPerMinute) {
      await redis.zadd(key(platform), now, `${now}-${Math.random().toString(36).slice(2)}`);
      await redis.pexpire(key(platform), WINDOW_MS);
      return;
    }

    // Wait until the oldest request leaves the window.
    const oldest = await redis.zrange(key(platform), 0, 0, 'WITHSCORES');
    const oldestTs = oldest.length >= 2 ? Number(oldest[1]) : now;
    const waitMs = Math.max(250, oldestTs + WINDOW_MS - now);
    logger.debug({ platform, waitMs }, 'rate limit reached — waiting');
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
}
