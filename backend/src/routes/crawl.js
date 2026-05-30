/**
 * Crawl routes:
 *   POST /api/crawl/trigger — enqueue a crawl job.
 *   GET  /api/crawl/status  — list jobs + aggregate stats.
 *
 * These are intentionally NOT cached: crawl state changes frequently and the
 * monitor polls for fresh data.
 */
import { triggerCrawl, listCrawlJobs, crawlStats } from '../services/crawlService.js';
import { crawlTriggerBody, crawlStatusQuery, parseOrThrow } from '../models/schemas.js';

/** @param {import('fastify').FastifyInstance} fastify */
export default async function crawlRoutes(fastify) {
  fastify.post('/api/crawl/trigger', async (request, reply) => {
    const body = parseOrThrow(crawlTriggerBody, request.body);
    const result = await triggerCrawl(body);
    reply.code(201);
    return { ...result, meta: { request_id: request.requestId } };
  });

  fastify.get('/api/crawl/status', async (request) => {
    const opts = parseOrThrow(crawlStatusQuery, request.query);
    const [jobs, stats] = await Promise.all([listCrawlJobs(opts), crawlStats()]);
    return { stats, jobs, meta: { request_id: request.requestId } };
  });
}
