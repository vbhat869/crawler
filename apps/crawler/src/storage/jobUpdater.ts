/** Crawl-job lifecycle persistence: claim pending jobs and update their status. */
import type { Pool } from 'pg';
import type { CrawlJobRow } from '../types/index.js';

/**
 * Atomically claim the next pending job. Uses FOR UPDATE SKIP LOCKED so multiple
 * crawler instances can run concurrently without grabbing the same job.
 */
export async function claimNextPendingJob(pool: Pool): Promise<CrawlJobRow | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query<CrawlJobRow>(
      `SELECT job_id, url, platform, crawl_type, retry_count
       FROM crawl_jobs
       WHERE status = 'pending'
       ORDER BY priority ASC, created_at ASC
       LIMIT 1
       FOR UPDATE SKIP LOCKED`,
    );
    const job = res.rows[0];
    if (!job) {
      await client.query('COMMIT');
      return null;
    }
    await client.query(
      `UPDATE crawl_jobs
       SET status = 'running', started_at = NOW(), error_message = NULL
       WHERE job_id = $1`,
      [job.job_id],
    );
    await client.query('COMMIT');
    return job;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/** Mark a job complete, recording the first crawled product for the detail view. */
export async function markComplete(
  pool: Pool,
  jobId: string,
  resultProductId: string | null,
  newPrice: number | null,
): Promise<void> {
  await pool.query(
    `UPDATE crawl_jobs
     SET status = 'complete', completed_at = NOW(), error_message = NULL,
         result_product_id = $2, result_new_price = $3
     WHERE job_id = $1`,
    [jobId, resultProductId, newPrice],
  );
}

/** Requeue a job for retry (status back to pending, bump retry_count). */
export async function markRetry(
  pool: Pool,
  jobId: string,
  errorMessage: string,
  retryCount: number,
): Promise<void> {
  await pool.query(
    `UPDATE crawl_jobs
     SET status = 'pending', error_message = $2, retry_count = $3, started_at = NULL
     WHERE job_id = $1`,
    [jobId, errorMessage, retryCount],
  );
}

/** Send a job to the dead-letter queue after exhausting retries. */
export async function markDlq(pool: Pool, jobId: string, errorMessage: string): Promise<void> {
  await pool.query(
    `UPDATE crawl_jobs
     SET status = 'dlq', completed_at = NOW(), error_message = $2
     WHERE job_id = $1`,
    [jobId, errorMessage],
  );
}

/** Mark a job failed (non-retryable). */
export async function markFailed(pool: Pool, jobId: string, errorMessage: string): Promise<void> {
  await pool.query(
    `UPDATE crawl_jobs
     SET status = 'failed', completed_at = NOW(), error_message = $2
     WHERE job_id = $1`,
    [jobId, errorMessage],
  );
}
