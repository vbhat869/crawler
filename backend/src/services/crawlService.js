/**
 * Crawl job management. The prototype does not run a real crawler; instead it
 * persists job rows and surfaces their lifecycle so the dashboard has something
 * meaningful to monitor.
 */
import { query } from '../db/postgres.js';

// Rough heuristic for the "estimated time" hint returned on trigger.
const ESTIMATED_SECONDS_BY_TYPE = { full: 45, price: 12, availability: 8 };

/**
 * Insert a new pending crawl job.
 * @param {{ url: string, platform: string, crawl_type: string, priority: number }} input
 * @returns {Promise<{ job_id: string, status: string, estimated_time_seconds: number }>}
 */
export async function triggerCrawl(input) {
  const sql = `
    INSERT INTO crawl_jobs (url, platform, crawl_type, priority, status)
    VALUES ($1, $2, $3, $4, 'pending')
    RETURNING job_id, status;
  `;
  const result = await query(sql, [
    input.url,
    input.platform,
    input.crawl_type,
    input.priority,
  ]);
  const row = result.rows[0];
  return {
    job_id: row.job_id,
    status: row.status,
    estimated_time_seconds: ESTIMATED_SECONDS_BY_TYPE[input.crawl_type] ?? 45,
  };
}

/**
 * List crawl jobs with optional filters, newest first, including a computed
 * duration in seconds for completed jobs.
 * @param {{ platform?: string, status?: string, limit?: number }} opts
 * @returns {Promise<object[]>}
 */
export async function listCrawlJobs(opts = {}) {
  const values = [];
  const filters = [];
  if (opts.platform) {
    values.push(opts.platform);
    filters.push(`platform = $${values.length}`);
  }
  if (opts.status) {
    values.push(opts.status);
    filters.push(`status = $${values.length}`);
  }
  const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  values.push(opts.limit ?? 20);
  const limitParam = `$${values.length}`;

  const sql = `
    SELECT job_id, url, platform, crawl_type, priority, status, retry_count,
      error_message, started_at, completed_at, created_at,
      CASE
        WHEN started_at IS NOT NULL AND completed_at IS NOT NULL
        THEN EXTRACT(EPOCH FROM (completed_at - started_at))::int
        ELSE NULL
      END AS duration_seconds
    FROM crawl_jobs
    ${whereSql}
    ORDER BY created_at DESC
    LIMIT ${limitParam};
  `;
  const result = await query(sql, values);
  return result.rows;
}

/**
 * Aggregate crawl statistics for the monitor dashboard.
 * @returns {Promise<{ total: number, success_rate: number, avg_duration_seconds: number, dlq_count: number }>}
 */
export async function crawlStats() {
  const sql = `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE status = 'complete')::int AS completed,
      COUNT(*) FILTER (WHERE status = 'failed' AND retry_count >= 3)::int AS dlq_count,
      COALESCE(AVG(EXTRACT(EPOCH FROM (completed_at - started_at)))
        FILTER (WHERE started_at IS NOT NULL AND completed_at IS NOT NULL), 0)::int AS avg_duration_seconds
    FROM crawl_jobs;
  `;
  const result = await query(sql);
  const row = result.rows[0];
  const successRate = row.total > 0 ? Math.round((row.completed / row.total) * 100) : 0;
  return {
    total: row.total,
    success_rate: successRate,
    avg_duration_seconds: row.avg_duration_seconds,
    dlq_count: row.dlq_count,
  };
}

/** Pick a random product + platform for the SSE demo price simulation. */
export async function randomPriceTarget() {
  const sql = `
    SELECT product_id, platforms
    FROM products
    ORDER BY RANDOM()
    LIMIT 1;
  `;
  const result = await query(sql);
  return result.rows[0] || null;
}
