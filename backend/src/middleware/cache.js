/**
 * Redis caching helper. Routes call `cache.getOrSet(key, ttl, producer)`:
 *   - On hit  → returns the cached value and records a hit.
 *   - On miss → runs the producer, stores the JSON result with a TTL, records a miss.
 *
 * Hit/miss counters live in Redis so `/api/debug/cache-stats` can report a live
 * hit rate, demonstrating the cache is actually doing work.
 */
const HITS_KEY = 'cache:stats:hits';
const MISSES_KEY = 'cache:stats:misses';
const KEY_PREFIX = 'cache:';

/**
 * @param {import('ioredis').Redis} redis
 */
export function createCache(redis) {
  return {
    /**
     * Fetch from cache or compute-and-store.
     * @template T
     * @param {string} key - Cache key (will be namespaced under `cache:`).
     * @param {number} ttlSeconds
     * @param {() => Promise<T>} producer
     * @returns {Promise<{ value: T, hit: boolean }>}
     */
    async getOrSet(key, ttlSeconds, producer) {
      const namespaced = `${KEY_PREFIX}${key}`;
      try {
        const cached = await redis.get(namespaced);
        if (cached !== null) {
          await redis.incr(HITS_KEY);
          return { value: JSON.parse(cached), hit: true };
        }
      } catch {
        // Cache read failures must never break the request — fall through to producer.
      }

      const value = await producer();

      try {
        await redis.set(namespaced, JSON.stringify(value), 'EX', ttlSeconds);
        await redis.incr(MISSES_KEY);
      } catch {
        // Ignore cache write failures.
      }
      return { value, hit: false };
    },

    /**
     * Invalidate keys matching a glob pattern (e.g. `product:*`).
     * @param {string} pattern
     */
    async invalidate(pattern) {
      const keys = await redis.keys(`${KEY_PREFIX}${pattern}`);
      if (keys.length > 0) await redis.del(...keys);
      return keys.length;
    },

    /**
     * Report aggregate cache statistics.
     * @returns {Promise<{ hits: number, misses: number, hit_rate: number, keys_count: number }>}
     */
    async stats() {
      const [hits, misses, keys] = await Promise.all([
        redis.get(HITS_KEY),
        redis.get(MISSES_KEY),
        redis.keys(`${KEY_PREFIX}*`),
      ]);
      const h = Number(hits) || 0;
      const m = Number(misses) || 0;
      const total = h + m;
      // Exclude the two counter keys from the cached-entry count.
      const keysCount = keys.filter((k) => k !== HITS_KEY && k !== MISSES_KEY).length;
      return {
        hits: h,
        misses: m,
        hit_rate: total > 0 ? Number((h / total).toFixed(3)) : 0,
        keys_count: keysCount,
      };
    },
  };
}
