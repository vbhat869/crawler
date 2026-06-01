/**
 * Redis caching helper. Routes call `cache.getOrSet(key, ttl, producer)`:
 *   - On hit  → returns the cached value and records a hit.
 *   - On miss → runs the producer, stores the JSON result with a TTL, records a miss.
 *
 * Hit/miss counters live in Redis so `/api/debug/cache-stats` can report a live
 * hit rate, demonstrating the cache is actually doing work.
 */
import type { Redis } from 'ioredis';

const HITS_KEY = 'cache:stats:hits';
const MISSES_KEY = 'cache:stats:misses';
const KEY_PREFIX = 'cache:';

export interface CacheStats {
  hits: number;
  misses: number;
  hit_rate: number;
  keys_count: number;
  memory_used_mb: number;
}

/** Apply ±10% jitter to a TTL so cache entries don't all expire at once. */
function jitterTtl(ttlSeconds: number): number {
  return Math.max(1, Math.round(ttlSeconds * (0.9 + Math.random() * 0.2)));
}

export interface Cache {
  getOrSet<T>(key: string, ttlSeconds: number, producer: () => Promise<T>): Promise<{ value: T; hit: boolean }>;
  invalidate(pattern: string): Promise<number>;
  stats(): Promise<CacheStats>;
}

export function createCache(redis: Redis): Cache {
  return {
    async getOrSet<T>(key: string, ttlSeconds: number, producer: () => Promise<T>) {
      const namespaced = `${KEY_PREFIX}${key}`;
      try {
        const cached = await redis.get(namespaced);
        if (cached !== null) {
          await redis.incr(HITS_KEY);
          return { value: JSON.parse(cached) as T, hit: true };
        }
      } catch {
        // Cache read failures must never break the request — fall through to producer.
      }

      const value = await producer();

      try {
        // TTL jitter (±10%) prevents synchronized expiry / cache stampedes.
        await redis.set(namespaced, JSON.stringify(value), 'EX', jitterTtl(ttlSeconds));
        await redis.incr(MISSES_KEY);
      } catch {
        // Ignore cache write failures.
      }
      return { value, hit: false };
    },

    async invalidate(pattern: string) {
      const keys = await redis.keys(`${KEY_PREFIX}${pattern}`);
      if (keys.length > 0) await redis.del(...keys);
      return keys.length;
    },

    async stats() {
      const [hits, misses, keys, memInfo] = await Promise.all([
        redis.get(HITS_KEY),
        redis.get(MISSES_KEY),
        redis.keys(`${KEY_PREFIX}*`),
        redis.info('memory').catch(() => ''),
      ]);
      const h = Number(hits) || 0;
      const m = Number(misses) || 0;
      const total = h + m;
      // Exclude the two counter keys from the cached-entry count.
      const keysCount = keys.filter((k) => k !== HITS_KEY && k !== MISSES_KEY).length;
      // Parse `used_memory:<bytes>` out of Redis INFO memory.
      const usedBytes = Number(/used_memory:(\d+)/.exec(memInfo)?.[1] ?? 0);
      return {
        hits: h,
        misses: m,
        // Percentage with one decimal, e.g. 93.5 (matches the demo contract).
        hit_rate: total > 0 ? Number(((h / total) * 100).toFixed(1)) : 0,
        keys_count: keysCount,
        memory_used_mb: Number((usedBytes / (1024 * 1024)).toFixed(1)),
      };
    },
  };
}
