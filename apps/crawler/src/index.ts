/**
 * Crawler service entry point.
 *
 * Continuously polls the crawl_jobs table for pending work. For each job it runs
 * a REAL Playwright crawl against the target site, UPSERTs extracted products
 * into PostgreSQL, and updates the job's status (running → complete / pending
 * retry / dlq). New products are handed to the ML service for enrichment.
 */
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { pool, redis, closeDb } from './storage/db.js';
import { closeBrowser } from './core/browser.js';
import { crawlProducts } from './core/crawler.js';
import { upsertCrawledProduct } from './storage/productWriter.js';
import {
  claimNextPendingJob,
  markComplete,
  markRetry,
  markDlq,
} from './storage/jobUpdater.js';
import { getSiteConfig, extractSearchQuery, supportedPlatforms } from './config/sites/index.js';
import { ChallengeError, classifyError } from './core/challenge.js';

const MAX_RETRIES = 5;
// Must match the backend's CRAWL_CHANNEL (services/channels.ts) so the crawl
// monitor's SSE stream reflects status changes live, not just newly-queued jobs.
const CRAWL_CHANNEL = 'crawl:events';
let running = true;

/** Notify the crawl SSE stream that a job changed state. Best-effort. */
async function publishCrawlChange(jobId: string, status: string): Promise<void> {
  await redis
    .publish(CRAWL_CHANNEL, JSON.stringify({ at: new Date().toISOString(), jobId, status }))
    .catch(() => undefined);
}

/**
 * Ask the backend to enrich + PERSIST newly crawled products. Sending the
 * product_id is what lets the backend write the normalised attributes back onto
 * the row (without it, enrichment is computed but never saved).
 */
async function triggerEnrichment(
  items: { product_id: string; title: string }[],
): Promise<void> {
  if (items.length === 0) return;
  try {
    await fetch(`${env.backendUrl}/api/enrich`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ products: items }),
    });
  } catch (err) {
    logger.warn({ err: String(err) }, 'enrichment request failed');
  }
}

/** Recover jobs left 'running' by a previous crashed instance. */
async function recoverStaleJobs(): Promise<void> {
  const res = await pool.query(
    `UPDATE crawl_jobs
     SET status = 'pending', started_at = NULL
     WHERE status = 'running' AND started_at < NOW() - INTERVAL '5 minutes'
     RETURNING job_id`,
  );
  if (res.rowCount && res.rowCount > 0) {
    logger.info({ count: res.rowCount }, 'recovered stale running jobs');
  }
}

async function processJob(job: Awaited<ReturnType<typeof claimNextPendingJob>>): Promise<void> {
  if (!job) return;
  logger.info({ jobId: job.job_id, platform: job.platform, url: job.url }, 'crawl started');
  // The job was just claimed (status → running): push it to the monitor.
  await publishCrawlChange(job.job_id, 'running');

  try {
    const config = getSiteConfig(job.platform);
    const query = extractSearchQuery(job.url);
    const results = await crawlProducts(config, query, job.job_id, redis);

    const newProducts: { product_id: string; title: string }[] = [];
    let firstProductId: string | null = null;
    let firstPrice: number | null = null;

    for (const product of results) {
      const outcome = await upsertCrawledProduct(product, pool);
      if (!outcome) continue;
      if (!firstProductId) {
        firstProductId = outcome.productId;
        firstPrice = product.price;
      }
      if (outcome.isNew && product.title) {
        newProducts.push({ product_id: outcome.productId, title: product.title });
      }
    }

    await markComplete(pool, job.job_id, firstProductId, firstPrice);
    await publishCrawlChange(job.job_id, 'complete');
    logger.info(
      { jobId: job.job_id, found: results.length, newProducts: newProducts.length },
      'crawl complete',
    );

    if (newProducts.length > 0) {
      await triggerEnrichment(newProducts);
    }
  } catch (err) {
    const reason = classifyError(err);

    // Anti-bot challenges are non-retryable: the same IP/fingerprint will be
    // blocked again, so go straight to the DLQ. The fix is rotating residential
    // proxies / a managed unblock provider, not more retries.
    if (err instanceof ChallengeError) {
      await markDlq(pool, job.job_id, reason);
      await publishCrawlChange(job.job_id, 'dlq');
      logger.error(
        { jobId: job.job_id, challenge: err.challenge, reason },
        'crawl blocked → DLQ (non-retryable)',
      );
      return;
    }

    const nextRetry = job.retry_count + 1;
    if (nextRetry <= MAX_RETRIES) {
      await markRetry(pool, job.job_id, reason, nextRetry);
      await publishCrawlChange(job.job_id, 'pending');
      logger.warn({ jobId: job.job_id, retry: nextRetry, error: reason }, 'crawl failed — requeued');
    } else {
      await markDlq(pool, job.job_id, reason);
      await publishCrawlChange(job.job_id, 'dlq');
      logger.error({ jobId: job.job_id, error: reason }, 'crawl failed permanently → DLQ');
    }
  }
}

async function main(): Promise<void> {
  logger.info({ platforms: supportedPlatforms(), headless: env.headless }, 'crawler started');
  await recoverStaleJobs().catch((e) => logger.warn({ err: String(e) }, 'recover failed'));

  while (running) {
    try {
      const job = await claimNextPendingJob(pool);
      if (job) {
        await processJob(job);
      } else {
        await new Promise((resolve) => setTimeout(resolve, env.pollIntervalMs));
      }
    } catch (err) {
      logger.error({ error: err instanceof Error ? err.message : String(err) }, 'poll loop error');
      await new Promise((resolve) => setTimeout(resolve, env.pollIntervalMs));
    }
  }
}

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'shutting down');
  running = false;
  await closeBrowser().catch(() => undefined);
  await closeDb();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

main().catch((err) => {
  logger.error({ error: err instanceof Error ? err.message : String(err) }, 'fatal');
  process.exit(1);
});
