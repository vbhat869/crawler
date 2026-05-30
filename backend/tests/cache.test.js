import { jest } from '@jest/globals';
import { createCache } from '../src/middleware/cache.js';

/** Minimal in-memory Redis stand-in implementing the methods the cache uses. */
function makeFakeRedis() {
  const store = new Map();
  return {
    store,
    async get(k) {
      return store.has(k) ? store.get(k) : null;
    },
    async set(k, v) {
      store.set(k, v);
      return 'OK';
    },
    async incr(k) {
      const n = (Number(store.get(k)) || 0) + 1;
      store.set(k, String(n));
      return n;
    },
    async keys(pattern) {
      const prefix = pattern.replace('*', '');
      return [...store.keys()].filter((k) => k.startsWith(prefix));
    },
    async del(...ks) {
      ks.forEach((k) => store.delete(k));
      return ks.length;
    },
  };
}

describe('cache.getOrSet', () => {
  test('miss runs the producer and stores the value', async () => {
    const cache = createCache(makeFakeRedis());
    const producer = jest.fn(async () => ({ answer: 42 }));

    const result = await cache.getOrSet('k1', 60, producer);

    expect(result.hit).toBe(false);
    expect(result.value).toEqual({ answer: 42 });
    expect(producer).toHaveBeenCalledTimes(1);
  });

  test('second call hits cache and does not re-run the producer', async () => {
    const cache = createCache(makeFakeRedis());
    const producer = jest.fn(async () => ({ answer: 42 }));

    await cache.getOrSet('k1', 60, producer);
    const second = await cache.getOrSet('k1', 60, producer);

    expect(second.hit).toBe(true);
    expect(second.value).toEqual({ answer: 42 });
    expect(producer).toHaveBeenCalledTimes(1);
  });

  test('tracks hit/miss counters and reports a hit rate', async () => {
    const cache = createCache(makeFakeRedis());
    const producer = async () => ({ v: 1 });

    await cache.getOrSet('a', 60, producer); // miss
    await cache.getOrSet('a', 60, producer); // hit
    await cache.getOrSet('b', 60, producer); // miss

    const stats = await cache.stats();
    expect(stats.hits).toBe(1);
    expect(stats.misses).toBe(2);
    expect(stats.hit_rate).toBeCloseTo(0.333, 2);
    expect(stats.keys_count).toBe(2);
  });

  test('invalidate removes matching keys', async () => {
    const cache = createCache(makeFakeRedis());
    await cache.getOrSet('product:1', 60, async () => ({ id: 1 }));
    await cache.getOrSet('product:2', 60, async () => ({ id: 2 }));

    const removed = await cache.invalidate('product:*');
    expect(removed).toBe(2);

    const after = await cache.getOrSet('product:1', 60, async () => ({ id: 99 }));
    expect(after.hit).toBe(false);
    expect(after.value).toEqual({ id: 99 });
  });
});
