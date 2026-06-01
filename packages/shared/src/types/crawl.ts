/** Crawl job lifecycle types shared by backend + frontend. */

export type CrawlType = 'full' | 'price_only' | 'availability';
export type CrawlStatus = 'pending' | 'running' | 'complete' | 'failed' | 'dlq';

export interface CrawlJob {
  job_id: string;
  url: string;
  platform: string;
  crawl_type: CrawlType;
  priority: number;
  status: CrawlStatus;
  retry_count: number;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  duration_ms: number | null;
  created_at: string;
}
