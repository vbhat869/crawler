-- ===========================================================================
-- 002_crawl_results.sql — record what a completed crawl actually changed
-- so the dashboard can link a job to the product/price it produced.
-- ===========================================================================

ALTER TABLE crawl_jobs ADD COLUMN IF NOT EXISTS result_product_id VARCHAR(32);
ALTER TABLE crawl_jobs ADD COLUMN IF NOT EXISTS result_old_price  NUMERIC(10,2);
ALTER TABLE crawl_jobs ADD COLUMN IF NOT EXISTS result_new_price  NUMERIC(10,2);
