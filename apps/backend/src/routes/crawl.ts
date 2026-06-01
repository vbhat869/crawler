/**
 * Crawl routes:
 *   POST /api/crawl/trigger — enqueue a crawl job.
 *   GET  /api/crawl/status  — list jobs + aggregate stats.
 *
 * These are intentionally NOT cached: crawl state changes frequently and the
 * monitor refreshes on demand via the SSE stream below.
 */
import type { FastifyInstance } from 'fastify';
import { triggerCrawl, listCrawlJobs, crawlStats } from '../services/crawlService.js';
import { createRedisConnection } from '../db/redis.js';
import { CRAWL_CHANNEL } from '../services/channels.js';
import { crawlTriggerBody, crawlStatusQuery, parseOrThrow } from '../models/schemas.js';

const KEEPALIVE_MS = 30000;

export default async function crawlRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.post('/api/crawl/trigger', async (request, reply) => {
    const body = parseOrThrow(crawlTriggerBody, request.body);
    const result = await triggerCrawl(body);
    reply.code(201);
    return { ...result, meta: { request_id: request.requestId } };
  });

  fastify.get('/api/crawl/status', async (request) => {
    const opts = parseOrThrow(crawlStatusQuery, request.query);
    const [{ jobs, total, page, limit }, stats] = await Promise.all([
      listCrawlJobs(opts),
      crawlStats(),
    ]);
    return {
      stats,
      jobs,
      pagination: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) },
      meta: { request_id: request.requestId },
    };
  });

  // SSE: notify clients whenever crawl state changes, so the dashboard can pull
  // fresh status on demand instead of polling on a fixed interval.
  fastify.get('/api/crawl/stream', async (request, reply) => {
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    });
    reply.raw.write('retry: 5000\n\n');
    // Comment-only "connected" marker. We intentionally do NOT emit a
    // crawl-change here — the client already does its initial status fetch via
    // useQuery on mount, so emitting one would cause a redundant refetch.
    reply.raw.write(': connected\n\n');

    const subscriber = createRedisConnection();
    await subscriber.subscribe(CRAWL_CHANNEL);
    subscriber.on('message', (_channel: string, message: string) => {
      reply.raw.write(`event: crawl-change\ndata: ${message}\n\n`);
    });

    const keepalive = setInterval(() => {
      reply.raw.write(': ping\n\n');
    }, KEEPALIVE_MS);

    request.raw.on('close', () => {
      clearInterval(keepalive);
      subscriber.unsubscribe(CRAWL_CHANNEL).catch(() => {});
      subscriber.quit().catch(() => {});
    });

    return reply;
  });
}
