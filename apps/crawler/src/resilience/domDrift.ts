/**
 * DOM-drift detection. Tracks the null-extraction rate per platform over the
 * last 50 HTTP-200 responses. If >80% of those returned null selectors, the
 * site's markup has likely changed (drift) and we flag/pause it.
 */
import type { Redis } from 'ioredis';
import { logger } from '../utils/logger.js';

const WINDOW = 50;
const DRIFT_THRESHOLD = 0.8;

function key(platform: string): string {
  return `drift:${platform}`;
}
function flagKey(platform: string): string {
  return `drift:${platform}:flagged`;
}

/** Record one extraction outcome (true = got data, false = null/empty). */
export async function trackExtraction(
  redis: Redis,
  platform: string,
  success: boolean,
): Promise<void> {
  await redis.lpush(key(platform), success ? '1' : '0');
  await redis.ltrim(key(platform), 0, WINDOW - 1);
}

/** Compute current null-rate and whether the platform is in drift. */
export async function checkDomDrift(
  redis: Redis,
  platform: string,
): Promise<{ isDrift: boolean; nullRate: number; samples: number }> {
  const entries = await redis.lrange(key(platform), 0, WINDOW - 1);
  if (entries.length < 10) return { isDrift: false, nullRate: 0, samples: entries.length };

  const nulls = entries.filter((e) => e === '0').length;
  const nullRate = nulls / entries.length;
  const isDrift = nullRate > DRIFT_THRESHOLD;

  if (isDrift) {
    await redis.set(flagKey(platform), String(nullRate), 'EX', 3600);
    logger.error(
      { platform, nullRate: Number(nullRate.toFixed(2)), samples: entries.length },
      'DOM DRIFT detected — selectors likely broken',
    );
  }
  return { isDrift, nullRate, samples: entries.length };
}
