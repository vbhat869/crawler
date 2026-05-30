/**
 * Product routes:
 *   GET /api/products      — filtered, sorted, cursor-paginated list (cached 300s).
 *   GET /api/products/:id  — single product (cached 60s).
 *
 * NOTE: /api/products/compare is registered separately (compare.js) but Fastify's
 * radix router resolves the static `compare` segment before the `:id` param, so
 * there is no collision.
 */
import { createHash } from 'node:crypto';
import { listProducts, getProductById } from '../services/productService.js';
import { productListQuery, parseOrThrow } from '../models/schemas.js';
import { config } from '../config/index.js';

/** Stable hash of an object for use in cache keys. */
function hashParams(obj) {
  const sorted = Object.keys(obj)
    .sort()
    .reduce((acc, k) => {
      if (obj[k] !== undefined) acc[k] = obj[k];
      return acc;
    }, {});
  return createHash('sha1').update(JSON.stringify(sorted)).digest('hex').slice(0, 16);
}

/** @param {import('fastify').FastifyInstance} fastify */
export default async function productRoutes(fastify) {
  fastify.get('/api/products', async (request, reply) => {
    const params = parseOrThrow(productListQuery, request.query);
    const key = `products:list:${hashParams(params)}`;

    const { value, hit } = await fastify.cache.getOrSet(
      key,
      config.cacheTtl.productList,
      () => listProducts(params),
    );

    reply.header('X-Cache', hit ? 'HIT' : 'MISS');
    return {
      ...value,
      meta: { cache_hit: hit, request_id: request.requestId },
    };
  });

  fastify.get('/api/products/:id', async (request, reply) => {
    const { id } = request.params;
    const key = `product:${id}`;

    const { value, hit } = await fastify.cache.getOrSet(
      key,
      config.cacheTtl.productDetail,
      () => getProductById(id),
    );

    reply.header('X-Cache', hit ? 'HIT' : 'MISS');
    return { data: value, meta: { cache_hit: hit, request_id: request.requestId } };
  });
}
