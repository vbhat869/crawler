/**
 * Price history route:
 *   GET /api/products/:id/price-history — daily/weekly price series (cached 120s).
 */
import { getPriceHistory } from '../services/priceService.js';
import { priceHistoryQuery, parseOrThrow } from '../models/schemas.js';
import { config } from '../config/index.js';

/** @param {import('fastify').FastifyInstance} fastify */
export default async function priceHistoryRoutes(fastify) {
  fastify.get('/api/products/:id/price-history', async (request, reply) => {
    const { id } = request.params;
    const opts = parseOrThrow(priceHistoryQuery, request.query);

    const key = `price_history:${id}:${opts.platform || 'all'}:${opts.from || 'def'}:${opts.to || 'def'}:${opts.granularity}`;

    const { value, hit } = await fastify.cache.getOrSet(
      key,
      config.cacheTtl.priceHistory,
      () => getPriceHistory(id, opts),
    );

    reply.header('X-Cache', hit ? 'HIT' : 'MISS');
    return { ...value, meta: { cache_hit: hit, request_id: request.requestId } };
  });
}
