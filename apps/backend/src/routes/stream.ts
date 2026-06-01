/**
 * Server-Sent Events route:
 *   GET /api/stream/prices — live price-change stream.
 *
 * Architecture: a dedicated Redis subscriber listens on the `price:alerts`
 * channel and forwards every message to the client as an SSE `price-change`
 * event. Events are now driven entirely by the real crawler — whenever a crawl
 * re-fetches a product and detects a genuine price change it publishes here.
 * (There is no synthetic price generator; the stream is quiet unless real data
 * actually moves.)
 */
import type { FastifyInstance } from 'fastify';
import { createRedisConnection } from '../db/redis.js';
import { PRICE_CHANNEL } from '../services/channels.js';

const CHANNEL = PRICE_CHANNEL;
const KEEPALIVE_MS = 30000;

export default async function streamRoutes(fastify: FastifyInstance): Promise<void> {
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
    subscriber.on('message', (_channel: string, message: string) => {
      reply.raw.write(`event: price-change\ndata: ${message}\n\n`);
    });

    const keepalive = setInterval(() => {
      reply.raw.write(': ping\n\n');
    }, KEEPALIVE_MS);

    request.raw.on('close', () => {
      clearInterval(keepalive);
      subscriber.unsubscribe(CHANNEL).catch(() => {});
      subscriber.quit().catch(() => {});
    });

    // Returning the reply tells Fastify we are handling the raw socket ourselves.
    return reply;
  });
}
