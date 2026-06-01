/**
 * Crawl job management via Drizzle ORM. The dedicated crawler service performs
 * the real Playwright crawls; this module persists job rows and surfaces their
 * lifecycle (and aggregate stats) so the dashboard has something to monitor.
 */
import { and, desc, eq, ilike, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/connection.js';
import { crawlJobs } from '../db/schema.js';
import { redis } from '../db/redis.js';
import { CRAWL_CHANNEL } from './channels.js';
import type { CrawlJob, CrawlStats } from '../types/domain.js';
import type { CrawlTriggerBody, CrawlStatusQuery } from '../models/schemas.js';

// Rough heuristic for the "estimated time" hint returned on trigger.
const ESTIMATED_SECONDS_BY_TYPE: Record<string, number> = { full: 45, price: 12, availability: 8 };

export interface TriggerResult {
  job_id: string;
  status: string;
  estimated_time_seconds: number;
}

/** Insert a new pending crawl job and notify SSE subscribers. */
export async function triggerCrawl(input: CrawlTriggerBody): Promise<TriggerResult> {
  const [row] = await db
    .insert(crawlJobs)
    .values({
      url: input.url,
      platform: input.platform,
      crawlType: input.crawl_type,
      priority: input.priority,
      status: 'pending',
    })
    .returning({ jobId: crawlJobs.jobId, status: crawlJobs.status });

  // Push the newly-queued job to SSE subscribers immediately.
  await redis.publish(CRAWL_CHANNEL, JSON.stringify({ at: new Date().toISOString() })).catch(() => {});
  return {
    job_id: row!.jobId,
    status: row!.status,
    estimated_time_seconds: ESTIMATED_SECONDS_BY_TYPE[input.crawl_type] ?? 45,
  };
}

export interface PaginatedCrawlJobs {
  jobs: CrawlJob[];
  total: number;
  page: number;
  limit: number;
}

/** Build the WHERE conditions shared by the list + count queries. */
function buildJobConditions(opts: Partial<CrawlStatusQuery>): SQL[] {
  const conditions: SQL[] = [];
  if (opts.platform) conditions.push(eq(crawlJobs.platform, opts.platform));
  if (opts.status) conditions.push(eq(crawlJobs.status, opts.status));
  // Free-text search across the target URL and job id.
  if (opts.q) {
    const term = `%${opts.q}%`;
    conditions.push(sql`(${crawlJobs.url} ILIKE ${term} OR ${crawlJobs.jobId}::text ILIKE ${term})`);
  }
  return conditions;
}

/**
 * List crawl jobs with optional filters/search, newest first, paginated.
 * Returns the page of jobs plus the total matching count for the UI pager.
 */
export async function listCrawlJobs(opts: Partial<CrawlStatusQuery> = {}): Promise<PaginatedCrawlJobs> {
  const page = opts.page && opts.page > 0 ? opts.page : 1;
  const limit = opts.limit ?? 10;
  const offset = (page - 1) * limit;
  const conditions = buildJobConditions(opts);
  const where = conditions.length ? and(...conditions) : undefined;

  const [rows, [countRow]] = await Promise.all([
    db
      .select({
      job_id: crawlJobs.jobId,
      url: crawlJobs.url,
      platform: crawlJobs.platform,
      crawl_type: crawlJobs.crawlType,
      priority: crawlJobs.priority,
      status: crawlJobs.status,
      retry_count: crawlJobs.retryCount,
      error_message: crawlJobs.errorMessage,
      started_at: crawlJobs.startedAt,
      completed_at: crawlJobs.completedAt,
      created_at: crawlJobs.createdAt,
      result_product_id: sql<string | null>`NULL`,
      result_old_price: sql<number | null>`NULL`,
      result_new_price: sql<number | null>`NULL`,
      duration_seconds: sql<number | null>`CASE
        WHEN ${crawlJobs.startedAt} IS NOT NULL AND ${crawlJobs.completedAt} IS NOT NULL
        THEN EXTRACT(EPOCH FROM (${crawlJobs.completedAt} - ${crawlJobs.startedAt}))::int
        ELSE NULL END`,
      })
      .from(crawlJobs)
      .where(where)
      .orderBy(desc(crawlJobs.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: sql<number>`COUNT(*)::int` })
      .from(crawlJobs)
      .where(where),
  ]);

  return {
    jobs: rows as unknown as CrawlJob[],
    total: countRow?.total ?? 0,
    page,
    limit,
  };
}

/** Aggregate crawl statistics for the monitor dashboard. */
export async function crawlStats(): Promise<CrawlStats> {
  const [row] = await db
    .select({
      total: sql<number>`COUNT(*)::int`,
      completed: sql<number>`COUNT(*) FILTER (WHERE ${crawlJobs.status} = 'complete')::int`,
      dlq_count: sql<number>`COUNT(*) FILTER (WHERE ${crawlJobs.status} = 'failed' AND ${crawlJobs.retryCount} >= 3)::int`,
      avg_duration_seconds: sql<number>`COALESCE(AVG(EXTRACT(EPOCH FROM (${crawlJobs.completedAt} - ${crawlJobs.startedAt})))
        FILTER (WHERE ${crawlJobs.startedAt} IS NOT NULL AND ${crawlJobs.completedAt} IS NOT NULL), 0)::int`,
    })
    .from(crawlJobs);

  const stats = row!;
  const successRate = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
  return {
    total: stats.total,
    success_rate: successRate,
    avg_duration_seconds: stats.avg_duration_seconds,
    dlq_count: stats.dlq_count,
  };
}
