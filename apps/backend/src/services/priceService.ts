/**
 * Price history and competitive intelligence queries.
 */
import { sql } from 'drizzle-orm';
import { db } from '../db/connection.js';
import type { PriceHistoryPoint } from '../types/domain.js';
import type { PriceHistoryQuery } from '../models/schemas.js';

const DEFAULT_HISTORY_DAYS = 90;

export interface PriceHistoryResult {
  product_id: string;
  history: PriceHistoryPoint[];
}

/** Fetch price history for a product, optionally filtered/aggregated weekly. */
export async function getPriceHistory(
  productId: string,
  opts: Partial<PriceHistoryQuery> = {},
): Promise<PriceHistoryResult> {
  const to = opts.to ? new Date(opts.to) : new Date();
  const from = opts.from
    ? new Date(opts.from)
    : new Date(to.getTime() - DEFAULT_HISTORY_DAYS * 24 * 60 * 60 * 1000);

  const fromIso = from.toISOString();
  const toIso = to.toISOString();
  const platformFilter = opts.platform ? sql`AND platform = ${opts.platform}` : sql``;

  const histQuery =
    opts.granularity === 'weekly'
      ? // Average price per ISO week per platform.
        sql`
          SELECT
            to_char(date_trunc('week', recorded_at), 'YYYY-MM-DD') AS date,
            platform,
            ROUND(AVG(price), 2)::float AS price,
            (ARRAY_AGG(availability ORDER BY recorded_at DESC))[1] AS availability
          FROM price_history
          WHERE product_id = ${productId}
            AND recorded_at BETWEEN ${fromIso}::timestamptz AND ${toIso}::timestamptz
            ${platformFilter}
          GROUP BY date_trunc('week', recorded_at), platform
          ORDER BY date_trunc('week', recorded_at) ASC, platform ASC
        `
      : sql`
          SELECT
            to_char(date_trunc('day', recorded_at), 'YYYY-MM-DD') AS date,
            platform,
            price::float AS price,
            availability
          FROM price_history
          WHERE product_id = ${productId}
            AND recorded_at BETWEEN ${fromIso}::timestamptz AND ${toIso}::timestamptz
            ${platformFilter}
          ORDER BY recorded_at ASC, platform ASC
        `;

  const result = await db.execute(histQuery);
  return { product_id: productId, history: result.rows as PriceHistoryPoint[] };
}

export interface CategoryLowest {
  category: string;
  product_id: string;
  title: string;
  price: number;
  platform: string;
}

/** Lowest current price per category (l1) across all platforms. */
export async function lowestPricePerCategory(): Promise<CategoryLowest[]> {
  const result = await db.execute(sql`
    WITH latest AS (
      SELECT DISTINCT ON (product_id, platform)
        product_id, platform, price, recorded_at
      FROM price_history
      ORDER BY product_id, platform, recorded_at DESC
    ),
    joined AS (
      SELECT
        p.category->>'l1' AS category,
        p.product_id,
        p.title,
        l.platform,
        l.price
      FROM latest l
      JOIN products p ON p.product_id = l.product_id
    ),
    ranked AS (
      SELECT *, ROW_NUMBER() OVER (PARTITION BY category ORDER BY price ASC) AS rn
      FROM joined
    )
    SELECT category, product_id, title, price::float AS price, platform
    FROM ranked WHERE rn = 1
    ORDER BY category
  `);
  return result.rows as CategoryLowest[];
}

export interface NewArrival {
  id: number;
  product_id: string;
  title: string;
  brand: string;
  category: unknown;
  best_price: number | null;
  created_at: string;
}

/** Products created within the last N days (new arrivals feed). */
export async function newArrivals(days = 7): Promise<NewArrival[]> {
  const result = await db.execute(sql`
    SELECT id, product_id, title, brand, category, attributes, platforms,
      enrichment_status, created_at,
      (SELECT MIN((p->'price'->>'current')::numeric)::float FROM jsonb_array_elements(platforms) p) AS best_price
    FROM products
    WHERE created_at >= NOW() - (${String(days)} || ' days')::interval
    ORDER BY created_at DESC
    LIMIT 10
  `);
  return result.rows as NewArrival[];
}

export interface PriceDrop {
  product_id: string;
  title: string;
  old_price: number;
  new_price: number;
  drop_pct: number;
  platform: string;
}

/** Biggest price drops in the last 24 hours (vs. the previous recorded price). */
export async function biggestPriceDrops24h(): Promise<PriceDrop[]> {
  const result = await db.execute(sql`
    WITH recent AS (
      SELECT
        ph.product_id, ph.platform, ph.price, ph.recorded_at,
        LAG(ph.price) OVER (PARTITION BY ph.product_id, ph.platform ORDER BY ph.recorded_at) AS prev_price
      FROM price_history ph
      WHERE ph.recorded_at >= NOW() - INTERVAL '2 days'
    ),
    drops AS (
      SELECT r.product_id, r.platform, r.prev_price AS old_price, r.price AS new_price,
        ROUND(((r.prev_price - r.price) / NULLIF(r.prev_price, 0)) * 100, 1) AS drop_pct
      FROM recent r
      WHERE r.prev_price IS NOT NULL
        AND r.price < r.prev_price
        AND r.recorded_at >= NOW() - INTERVAL '1 day'
    )
    SELECT d.product_id, p.title, d.old_price::float, d.new_price::float, d.drop_pct::float,
      d.platform
    FROM drops d
    JOIN products p ON p.product_id = d.product_id
    ORDER BY d.drop_pct DESC
    LIMIT 10
  `);
  return result.rows as PriceDrop[];
}

export interface OutOfStockAlert {
  product_id: string;
  title: string;
  platform: string;
  last_available: string | null;
}

/** Products currently out of stock, with the last date they were available. */
export async function outOfStockAlerts(): Promise<OutOfStockAlert[]> {
  const result = await db.execute(sql`
    WITH latest AS (
      SELECT DISTINCT ON (product_id, platform)
        product_id, platform, availability
      FROM price_history
      ORDER BY product_id, platform, recorded_at DESC
    ),
    last_available AS (
      SELECT product_id, platform, MAX(recorded_at) AS last_available
      FROM price_history
      WHERE availability = 'in_stock'
      GROUP BY product_id, platform
    )
    SELECT l.product_id, p.title, l.platform,
      to_char(la.last_available, 'YYYY-MM-DD') AS last_available
    FROM latest l
    JOIN products p ON p.product_id = l.product_id
    LEFT JOIN last_available la ON la.product_id = l.product_id AND la.platform = l.platform
    WHERE l.availability = 'out_of_stock'
    ORDER BY la.last_available DESC NULLS LAST
    LIMIT 15
  `);
  return result.rows as OutOfStockAlert[];
}
