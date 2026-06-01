/**
 * Writes crawled products into PostgreSQL using UPSERT. Matches the existing
 * `products` schema and nested platform-entry JSONB shape (price/rating objects)
 * so crawled items render in the same Product Explorer as seed data (they coexist).
 *
 * A product_id is derived deterministically from SHA-256(brand + normalised
 * title) so re-crawls update the same row instead of duplicating it. New
 * products start with enrichment_status='pending' so the ML service enriches
 * them.
 */
import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import type { ExtractionResult } from '../types/index.js';
import { logger } from '../utils/logger.js';

/** Native currency per platform (marketplaces in INR; books sandbox in GBP). */
const PLATFORM_CURRENCY: Record<string, string> = {
  amazon: 'INR',
  flipkart: 'INR',
  books: 'GBP',
};

function normaliseTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Deterministic 32-char product id from brand + normalised title. */
function deriveProductId(brand: string, title: string): string {
  return createHash('sha256')
    .update(`${brand.toLowerCase()}|${normaliseTitle(title)}`)
    .digest('hex')
    .slice(0, 32);
}

/** Naive brand guess from the title's first significant token (ML refines later). */
function deriveBrand(title: string): string {
  const token = title.trim().split(/\s+/)[0] ?? '';
  const clean = token.replace(/[^A-Za-z0-9&]/g, '');
  if (!clean) return 'Unknown';
  return clean.charAt(0).toUpperCase() + clean.slice(1, 120);
}

export interface UpsertOutcome {
  productId: string;
  isNew: boolean;
}

/**
 * UPSERT a single crawled product. Replaces this platform's entry inside the
 * platforms JSONB array (keeping other platforms), records a price_history row,
 * and returns whether the product was newly created.
 */
export async function upsertCrawledProduct(
  product: ExtractionResult,
  pool: Pool,
): Promise<UpsertOutcome | null> {
  if (!product.title || product.price == null) return null;

  const brand = deriveBrand(product.title);
  const productId = deriveProductId(brand, product.title);
  const currency = PLATFORM_CURRENCY[product.platform] ?? 'INR';
  const nowIso = new Date().toISOString();

  const current = product.price;
  const original = product.originalPrice ?? product.price;
  const discountPct = original > current ? Math.round(((original - current) / original) * 100) : 0;
  const platformEntry = {
    name: product.platform,
    external_id: productId,
    url: product.url,
    title: product.title,
    price: {
      current,
      original,
      discount_pct: discountPct,
      currency,
    },
    availability: product.availability,
    rating: {
      score: product.rating ?? 0,
      count: product.ratingCount ?? 0,
    },
    seller: brand,
    last_crawled_at: nowIso,
  };

  const images = product.imageUrl ? [product.imageUrl] : [];

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const res = await client.query<{ inserted: boolean }>(
      `INSERT INTO products
         (product_id, title, brand, category, attributes, platforms, images, enrichment_status, created_at, updated_at)
       VALUES ($1, $2, $3, '{}'::jsonb, '{}'::jsonb, $4::jsonb, $5, 'pending', NOW(), NOW())
       ON CONFLICT (product_id) DO UPDATE SET
         platforms = (
           SELECT COALESCE(jsonb_agg(e), '[]'::jsonb)
           FROM jsonb_array_elements(products.platforms) e
           WHERE e->>'name' <> $6
         ) || $4::jsonb,
         images = CASE
           WHEN COALESCE(array_length(products.images, 1), 0) = 0 THEN EXCLUDED.images
           ELSE products.images
         END,
         updated_at = NOW()
       RETURNING (xmax = 0) AS inserted`,
      [productId, product.title, brand, JSON.stringify([platformEntry]), images, product.platform],
    );

    await client.query(
      `INSERT INTO price_history (product_id, platform, price, original_price, currency, availability, recorded_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
      [
        productId,
        product.platform,
        product.price,
        product.originalPrice ?? null,
        currency,
        product.availability,
      ],
    );

    await client.query('COMMIT');
    const isNew = res.rows[0]?.inserted ?? false;
    logger.debug({ productId, platform: product.platform, isNew }, 'product upserted');
    return { productId, isNew };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    logger.error(
      { error: err instanceof Error ? err.message : String(err), title: product.title },
      'product upsert failed',
    );
    return null;
  } finally {
    client.release();
  }
}
