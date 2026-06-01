/**
 * Product routes:
 *   GET /api/products      — filtered, sorted, cursor-paginated list (cached 300s).
 *   GET /api/products/:id  — single product (cached 60s).
 *
 * NOTE: /api/products/compare is registered separately (compare.ts) but Fastify's
 * radix router resolves the static `compare` segment before the `:id` param, so
 * there is no collision.
 */
import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { listProducts, getProductById, getFacets } from '../services/productService.js';
import { productListQuery, facetsQuery, parseOrThrow } from '../models/schemas.js';
import { config } from '../config/index.js';

/** Stable hash of an object for use in cache keys. */
function hashParams(obj: Record<string, unknown>): string {
  const sorted = Object.keys(obj)
    .sort()
    .reduce<Record<string, unknown>>((acc, k) => {
      if (obj[k] !== undefined) acc[k] = obj[k];
      return acc;
    }, {});
  return createHash('sha1').update(JSON.stringify(sorted)).digest('hex').slice(0, 16);
}

export default async function productRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/api/products', async (request, reply) => {
    const params = parseOrThrow(productListQuery, request.query);
    const key = `products:list:${hashParams(params)}`;

    const { value, hit } = await fastify.cache.getOrSet(key, config.cacheTtl.productList, () =>
      listProducts(params),
    );

    reply.header('X-Cache', hit ? 'HIT' : 'MISS');
    return {
      ...value,
      meta: { cache_hit: hit, request_id: request.requestId },
    };
  });

  // Static segment resolves before the `:id` param in Fastify's radix router.
  fastify.get('/api/products/facets', async (request, reply) => {
    const { category } = parseOrThrow(facetsQuery, request.query);
    const key = `products:facets:${category ?? 'all'}`;

    const { value, hit } = await fastify.cache.getOrSet(key, config.cacheTtl.facets, () =>
      getFacets(category),
    );

    reply.header('X-Cache', hit ? 'HIT' : 'MISS');
    return { ...value, meta: { cache_hit: hit, request_id: request.requestId } };
  });

  fastify.get('/api/products/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const key = `product:${id}`;

    const { value, hit } = await fastify.cache.getOrSet(key, config.cacheTtl.productDetail, () =>
      getProductById(id),
    );

    reply.header('X-Cache', hit ? 'HIT' : 'MISS');
    return { data: value, meta: { cache_hit: hit, request_id: request.requestId } };
  });
}
