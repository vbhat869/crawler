/**
 * Per-domain circuit breaker backed by Redis sorted sets.
 *
 * Tracks pass/fail outcomes in a rolling 10-minute window. If the failure rate
 * exceeds 60% (with a minimum sample size), the circuit OPENS for 30 minutes and
 * the crawler stops hitting that platform.
 */
import type { Redis } from 'ioredis';
import { logger } from '../utils/logger.js';

const WINDOW_MS = 10 * 60 * 1000;
const OPEN_DURATION_MS = 30 * 60 * 1000;
const FAIL_THRESHOLD = 0.6;
const MIN_SAMPLES = 5;

function passKey(platform: string): string {
  return `circuit:${platform}:pass`;
}
function failKey(platform: string): string {
  return `circuit:${platform}:fail`;
}
function openKey(platform: string): string {
  return `circuit:${platform}:open`;
}

/** Record the outcome of a request for circuit-breaker accounting. */
export async function recordOutcome(
  redis: Redis,
  platform: string,
  success: boolean,
): Promise<void> {
  const now = Date.now();
  const key = success ? passKey(platform) : failKey(platform);
  const member = `${now}-${Math.random().toString(36).slice(2)}`;
  await redis.zadd(key, now, member);
  // Drop entries older than the window.
  await redis.zremrangebyscore(passKey(platform), 0, now - WINDOW_MS);
  await redis.zremrangebyscore(failKey(platform), 0, now - WINDOW_MS);
}

/** Returns true if the circuit for this platform is currently open. */
export async function isCircuitOpen(redis: Redis, platform: string): Promise<boolean> {
  if (await redis.exists(openKey(platform))) return true;

  const now = Date.now();
  const [passes, fails] = await Promise.all([
    redis.zcount(passKey(platform), now - WINDOW_MS, now),
    redis.zcount(failKey(platform), now - WINDOW_MS, now),
  ]);
  const total = passes + fails;
  if (total < MIN_SAMPLES) return false;

  const failRate = fails / total;
  if (failRate > FAIL_THRESHOLD) {
    await redis.set(openKey(platform), '1', 'PX', OPEN_DURATION_MS);
    logger.error(
      { platform, failRate: Number(failRate.toFixed(2)), total },
      'circuit breaker OPENED',
    );
    return true;
  }
  return false;
}
