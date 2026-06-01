/**
 * Competitive intelligence route:
 *   GET /api/competitive-intel — aggregated cross-platform insights (cached 600s).
 */
import type { FastifyInstance } from 'fastify';
import {
  lowestPricePerCategory,
  biggestPriceDrops24h,
  outOfStockAlerts,
  newArrivals,
} from '../services/priceService.js';
import { config } from '../config/index.js';

export default async function competitiveIntelRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/api/competitive-intel', async (request, reply) => {
    const { value, hit } = await fastify.cache.getOrSet(
      'competitive-intel:all',
      config.cacheTtl.competitiveIntel,
      async () => {
        const [byCategory, drops, oos, arrivals] = await Promise.all([
          lowestPricePerCategory(),
          biggestPriceDrops24h(),
          outOfStockAlerts(),
          newArrivals(7),
        ]);
        return {
          lowest_price_per_category: byCategory,
          biggest_price_drops_24h: drops,
          out_of_stock_alerts: oos,
          new_arrivals_7d: arrivals,
        };
      },
    );

    reply.header('X-Cache', hit ? 'HIT' : 'MISS');
    return { ...value, meta: { cache_hit: hit, request_id: request.requestId } };
  });
}
