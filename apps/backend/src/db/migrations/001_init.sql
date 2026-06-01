-- ===========================================================================
-- 001_init.sql — Catalog Intelligence Engine schema
-- Loaded automatically by the postgres container on first boot
-- (mounted into /docker-entrypoint-initdb.d).
-- ===========================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS products (
  id                BIGSERIAL PRIMARY KEY,
  product_id        VARCHAR(32) NOT NULL UNIQUE,
  title             TEXT NOT NULL,
  brand             VARCHAR(120) NOT NULL,
  category          JSONB NOT NULL DEFAULT '{}',
  attributes        JSONB NOT NULL DEFAULT '{}',
  platforms         JSONB NOT NULL DEFAULT '[]',
  variants          JSONB DEFAULT '[]',
  images            TEXT[] DEFAULT '{}',
  enrichment_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  confidence_scores JSONB DEFAULT '{}',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_brand ON products (brand);
CREATE INDEX IF NOT EXISTS idx_products_category ON products USING GIN (category jsonb_path_ops);
CREATE INDEX IF NOT EXISTS idx_products_platforms ON products USING GIN (platforms jsonb_path_ops);
CREATE INDEX IF NOT EXISTS idx_products_title_trgm ON products USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_enrichment ON products (enrichment_status) WHERE enrichment_status != 'complete';
CREATE INDEX IF NOT EXISTS idx_products_updated ON products (updated_at DESC);

CREATE TABLE IF NOT EXISTS price_history (
  id              BIGSERIAL PRIMARY KEY,
  product_id      VARCHAR(32) NOT NULL,
  platform        VARCHAR(32) NOT NULL,
  price           NUMERIC(10,2) NOT NULL,
  original_price  NUMERIC(10,2),
  currency        CHAR(3) DEFAULT 'INR',
  availability    VARCHAR(20) DEFAULT 'unknown',
  recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ph_product_time ON price_history (product_id, platform, recorded_at DESC);

CREATE TABLE IF NOT EXISTS crawl_jobs (
  job_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url           TEXT NOT NULL,
  platform      VARCHAR(32) NOT NULL,
  crawl_type    VARCHAR(20) NOT NULL DEFAULT 'full',
  priority      SMALLINT DEFAULT 2,
  status        VARCHAR(20) NOT NULL DEFAULT 'pending',
  retry_count   SMALLINT DEFAULT 0,
  error_message TEXT,
  started_at    TIMESTAMPTZ,
  completed_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cj_pending ON crawl_jobs (status, priority, created_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS product_mappings (
  id              BIGSERIAL PRIMARY KEY,
  master_id       VARCHAR(32) NOT NULL,
  platform        VARCHAR(32) NOT NULL,
  platform_sku    VARCHAR(120) NOT NULL,
  match_method    VARCHAR(20) NOT NULL,
  confidence      NUMERIC(4,3) NOT NULL,
  reviewed        BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_product_mappings_platform_sku ON product_mappings (platform, platform_sku);
CREATE INDEX IF NOT EXISTS idx_product_mappings_master ON product_mappings (master_id);
