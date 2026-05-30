/**
 * Server-Sent Events route:
 *   GET /api/stream/prices — live price-change stream.
 *
 * Architecture: a dedicated Redis subscriber listens on the `price:alerts`
 * channel and forwards every message to the client as an SSE `price-change`
 * event. For the demo, a timer publishes a synthetic price change every 15s so
 * the dashboard visibly updates without a real crawler running.
 */
import { redis, createRedisConnection } from '../db/redis.js';
import { randomPriceTarget } from '../services/crawlService.js';

const CHANNEL = 'price:alerts';
const KEEPALIVE_MS = 30000;
const DEMO_INTERVAL_MS = 15000;
const MAX_PRICE_SWING = 200;

/** @param {import('fastify').FastifyInstance} fastify */
export default async function streamRoutes(fastify) {
  fastify.get('/api/stream/prices', async (request, reply) => {
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    });
    // Tell the client our retry interval and send an initial comment.
    reply.raw.write('retry: 5000\n\n');
    reply.raw.write(': connected\n\n');

    const subscriber = createRedisConnection();
    await subscriber.subscribe(CHANNEL);
    subscriber.on('message', (_channel, message) => {
      reply.raw.write(`event: price-change\ndata: ${message}\n\n`);
    });

    const keepalive = setInterval(() => {
      reply.raw.write(': ping\n\n');
    }, KEEPALIVE_MS);

    // Demo: publish a small synthetic price change for a random product.
    const demo = setInterval(async () => {
      try {
        const target = await randomPriceTarget();
        if (!target) return;
        const platforms = Array.isArray(target.platforms) ? target.platforms : [];
        const chosen = platforms[Math.floor(Math.random() * platforms.length)] || {};
        const oldPrice = Number(chosen.price) || 2499;
        const delta = (Math.random() > 0.5 ? 1 : -1) * Math.floor(Math.random() * MAX_PRICE_SWING);
        const update = JSON.stringify({
          product_id: target.product_id,
          platform: chosen.platform || 'amazon',
          old_price: oldPrice,
          new_price: Math.max(1, oldPrice + delta),
          timestamp: new Date().toISOString(),
        });
        await redis.publish(CHANNEL, update);
      } catch {
        // Demo publishing is best-effort.
      }
    }, DEMO_INTERVAL_MS);

    request.raw.on('close', () => {
      clearInterval(keepalive);
      clearInterval(demo);
      subscriber.unsubscribe(CHANNEL).catch(() => {});
      subscriber.quit().catch(() => {});
    });

    // Returning the reply tells Fastify we are handling the raw socket ourselves.
    return reply;
  });
}
