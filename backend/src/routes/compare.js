/**
 * Comparison route:
 *   GET /api/products/compare?ids=id1,id2,id3 — up to 5 products (cached 120s).
 */
import { createHash } from 'node:crypto';
import { compareProducts } from '../services/compareService.js';
import { compareQuery, parseOrThrow } from '../models/schemas.js';
import { config } from '../config/index.js';

/** @param {import('fastify').FastifyInstance} fastify */
export default async function compareRoutes(fastify) {
  fastify.get('/api/products/compare', async (request, reply) => {
    const { ids } = parseOrThrow(compareQuery, request.query);
    // Sort ids so that the cache key is order-independent.
    const sortedHash = createHash('sha1')
      .update([...ids].sort().join(','))
      .digest('hex')
      .slice(0, 16);
    const key = `compare:${sortedHash}`;

    const { value, hit } = await fastify.cache.getOrSet(
      key,
      config.cacheTtl.compare,
      () => compareProducts(ids),
    );

    reply.header('X-Cache', hit ? 'HIT' : 'MISS');
    return { ...value, meta: { cache_hit: hit, request_id: request.requestId } };
  });
}
