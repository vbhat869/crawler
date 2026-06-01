/**
 * Drizzle ORM schema definitions for the catalog database.
 *
 * These mirror `migrations/0001_init.sql` (the canonical DDL applied at DB boot).
 * Drizzle is the type-safe access layer used by the services; the raw SQL file
 * remains the source of truth for indexes/extensions that Drizzle does not model.
 */
import {
  bigserial,
  boolean,
  char,
  index,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { Category, PlatformEntry, ProductAttributes, Variant } from '../types/domain.js';

/** Master catalog products with embedded platform listings (JSONB). */
export const products = pgTable(
  'products',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    productId: varchar('product_id', { length: 32 }).notNull().unique(),
    title: text('title').notNull(),
    brand: varchar('brand', { length: 120 }).notNull(),
    category: jsonb('category').$type<Category>().notNull().default({} as Category),
    attributes: jsonb('attributes')
      .$type<ProductAttributes>()
      .notNull()
      .default({} as ProductAttributes),
    platforms: jsonb('platforms').$type<PlatformEntry[]>().notNull().default([]),
    variants: jsonb('variants').$type<Variant[]>().default([]),
    images: text('images').array().default([]),
    enrichmentStatus: varchar('enrichment_status', { length: 20 }).notNull().default('pending'),
    confidenceScores: jsonb('confidence_scores').$type<Record<string, number>>().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    brandIdx: index('idx_products_brand').on(t.brand),
    updatedIdx: index('idx_products_updated').on(t.updatedAt),
  }),
);

/** Per-platform, per-day price observations (time series). */
export const priceHistory = pgTable(
  'price_history',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    productId: varchar('product_id', { length: 32 }).notNull(),
    platform: varchar('platform', { length: 32 }).notNull(),
    price: numeric('price', { precision: 10, scale: 2 }).notNull(),
    originalPrice: numeric('original_price', { precision: 10, scale: 2 }),
    currency: char('currency', { length: 3 }).notNull().default('INR'),
    availability: varchar('availability', { length: 20 }).default('unknown'),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    productTimeIdx: index('idx_ph_product_time').on(t.productId, t.platform, t.recordedAt),
    recordedIdx: index('idx_ph_recorded').on(t.recordedAt),
  }),
);

/** Crawl job queue + lifecycle records. */
export const crawlJobs = pgTable(
  'crawl_jobs',
  {
    jobId: uuid('job_id').primaryKey().defaultRandom(),
    url: text('url').notNull(),
    platform: varchar('platform', { length: 32 }).notNull(),
    crawlType: varchar('crawl_type', { length: 20 }).notNull().default('full'),
    priority: smallint('priority').notNull().default(2),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    retryCount: smallint('retry_count').notNull().default(0),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    platformIdx: index('idx_cj_platform').on(t.platform, t.createdAt),
  }),
);

/** Cross-platform dedup mappings (master product ↔ platform SKU). */
export const productMappings = pgTable(
  'product_mappings',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    masterId: varchar('master_id', { length: 32 }).notNull(),
    platform: varchar('platform', { length: 32 }).notNull(),
    platformSku: varchar('platform_sku', { length: 120 }).notNull(),
    matchMethod: varchar('match_method', { length: 20 }).notNull(),
    confidence: numeric('confidence', { precision: 4, scale: 3 }).notNull(),
    reviewed: boolean('reviewed').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    platformSkuIdx: uniqueIndex('idx_pm_platform_sku').on(t.platform, t.platformSku),
    masterIdx: index('idx_pm_master').on(t.masterId),
  }),
);

export type ProductRow = typeof products.$inferSelect;
export type NewProductRow = typeof products.$inferInsert;
export type CrawlJobRow = typeof crawlJobs.$inferSelect;
