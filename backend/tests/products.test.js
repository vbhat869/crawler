import { jest } from '@jest/globals';
import { AppError } from '../src/utils/errors.js';

// --- Mock external infrastructure so the API can be exercised in-process ------

/** In-memory Redis double covering cache + rate-limiter calls. */
function makeFakeRedis() {
  const store = new Map();
  const chain = {
    zremrangebyscore() { return chain; },
    zadd() { return chain; },
    zcard() { return chain; },
    pexpire() { return chain; },
    async exec() {
      return [[null, 0], [null, 1], [null, 1], [null, 1]];
    },
  };
  return {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async set(k, v) { store.set(k, v); return 'OK'; },
    async incr(k) { const n = (Number(store.get(k)) || 0) + 1; store.set(k, String(n)); return n; },
    async keys() { return [...store.keys()]; },
    async del(...ks) { ks.forEach((k) => store.delete(k)); return ks.length; },
    multi() { return chain; },
    duplicate() { return makeFakeRedis(); },
    on() {},
    async publish() { return 0; },
    async subscribe() {},
    async unsubscribe() {},
    async quit() {},
    async ping() { return 'PONG'; },
  };
}

const SAMPLE_PRODUCT = {
  id: 1,
  product_id: 'PRD00001',
  title: 'Nike Air Max 270 Black',
  brand: 'Nike',
  category: { l1: 'Footwear', l2: 'Sneakers', l3: 'Lifestyle' },
  attributes: { color: ['Black'], material: 'mesh', gender: 'Unisex' },
  platforms: [{ platform: 'amazon', price: 9999, rating: 4.5, availability: 'in_stock' }],
  enrichment_status: 'complete',
};

jest.unstable_mockModule('../src/db/redis.js', () => {
  const redis = makeFakeRedis();
  return {
    redis,
    createRedisConnection: () => redis.duplicate(),
    ping: async () => true,
    closeRedis: async () => {},
  };
});

jest.unstable_mockModule('../src/services/productService.js', () => ({
  listProducts: async (params) => {
    const data = params.brand && params.brand !== 'Nike' ? [] : [SAMPLE_PRODUCT];
    return {
      data,
      pagination: { next_cursor: null, has_more: false, total: data.length },
    };
  },
  getProductById: async (id) => {
    if (id === 'PRD00001') return SAMPLE_PRODUCT;
    throw new AppError('PRODUCT_NOT_FOUND', `Product with id '${id}' not found`, 404);
  },
  getProductsByIds: async () => [SAMPLE_PRODUCT],
}));

const { buildApp } = await import('../src/index.js');

let app;
beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(async () => {
  await app.close();
});

describe('GET /api/products', () => {
  test('returns a list with pagination + meta, and request/cache headers', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/products' });
    expect(res.statusCode).toBe(200);

    const body = res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data).toHaveLength(1);
    expect(body.pagination.total).toBe(1);
    expect(body.meta.cache_hit).toBe(false);

    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.headers['x-cache']).toBe('MISS');
  });

  test('applies brand filter (no match → empty)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/products?brand=Adidas' });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toHaveLength(0);
  });

  test('rejects an invalid sort value with 400', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/products?sort=banana' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/products/:id', () => {
  test('returns a found product', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/products/PRD00001' });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.product_id).toBe('PRD00001');
  });

  test('returns 404 with the standard error envelope when not found', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/products/missing' });
    expect(res.statusCode).toBe(404);
    const body = res.json();
    expect(body.error.code).toBe('PRODUCT_NOT_FOUND');
    expect(body.error.request_id).toBeDefined();
  });
});
