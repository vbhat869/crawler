import { describe, it, expect } from 'vitest';
import type { Redis } from 'ioredis';
import { trackExtraction, checkDomDrift } from '../src/resilience/domDrift.js';

/** In-memory fake of the small Redis surface domDrift uses (lists + set). */
function makeFakeRedis() {
  const lists = new Map<string, string[]>();
  const kv = new Map<string, string>();
  return {
    lpush: async (key: string, val: string) => {
      const arr = lists.get(key) ?? [];
      arr.unshift(val);
      lists.set(key, arr);
      return arr.length;
    },
    ltrim: async (key: string, start: number, stop: number) => {
      const arr = lists.get(key) ?? [];
      lists.set(key, arr.slice(start, stop + 1));
      return 'OK';
    },
    lrange: async (key: string, start: number, stop: number) => {
      const arr = lists.get(key) ?? [];
      return arr.slice(start, stop + 1);
    },
    set: async (key: string, val: string) => {
      kv.set(key, val);
      return 'OK';
    },
  } as unknown as Redis;
}

describe('checkDomDrift', () => {
  it('flags drift when >80% of recent extractions are null', async () => {
    const redis = makeFakeRedis();
    for (let i = 0; i < 12; i++) await trackExtraction(redis, 'amazon', false);
    const result = await checkDomDrift(redis, 'amazon');
    expect(result.isDrift).toBe(true);
    expect(result.nullRate).toBeGreaterThan(0.8);
  });

  it('does not flag drift when extractions are mostly successful', async () => {
    const redis = makeFakeRedis();
    for (let i = 0; i < 15; i++) await trackExtraction(redis, 'flipkart', true);
    const result = await checkDomDrift(redis, 'flipkart');
    expect(result.isDrift).toBe(false);
    expect(result.nullRate).toBe(0);
  });

  it('stays quiet with too few samples', async () => {
    const redis = makeFakeRedis();
    for (let i = 0; i < 3; i++) await trackExtraction(redis, 'books', false);
    const result = await checkDomDrift(redis, 'books');
    expect(result.isDrift).toBe(false);
  });
});
