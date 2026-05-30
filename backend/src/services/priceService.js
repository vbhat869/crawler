/**
 * Price history and competitive intelligence queries.
 */
import { query } from '../db/postgres.js';

const DEFAULT_HISTORY_DAYS = 90;

/**
 * Fetch price history for a product, optionally filtered by platform and
 * aggregated weekly.
 * @param {string} productId
 * @param {{ platform?: string, from?: string, to?: string, granularity?: 'daily'|'weekly' }} opts
 * @returns {Promise<{ product_id: string, history: object[] }>}
 */
export async function getPriceHistory(productId, opts = {}) {
  const to = opts.to ? new Date(opts.to) : new Date();
  const from = opts.from
    ? new Date(opts.from)
    : new Date(to.getTime() - DEFAULT_HISTORY_DAYS * 24 * 60 * 60 * 1000);

  const values = [productId, from.toISOString(), to.toISOString()];
  let platformFilter = '';
  if (opts.platform) {
    values.push(opts.platform);
    platformFilter = `AND platform = $${values.length}`;
  }

  let sql;
  if (opts.granularity === 'weekly') {
    // Average price per ISO week per platform.
    sql = `
      SELECT
        to_char(date_trunc('week', recorded_at), 'YYYY-MM-DD') AS date,
        platform,
        ROUND(AVG(price), 2)::float AS price,
        (ARRAY_AGG(availability ORDER BY recorded_at DESC))[1] AS availability
      FROM price_history
      WHERE product_id = $1
        AND recorded_at BETWEEN $2::timestamptz AND $3::timestamptz
        ${platformFilter}
      GROUP BY date_trunc('week', recorded_at), platform
      ORDER BY date_trunc('week', recorded_at) ASC, platform ASC;
    `;
  } else {
    sql = `
      SELECT
        to_char(date_trunc('day', recorded_at), 'YYYY-MM-DD') AS date,
        platform,
        price::float AS price,
        availability
      FROM price_history
      WHERE product_id = $1
        AND recorded_at BETWEEN $2::timestamptz AND $3::timestamptz
        ${platformFilter}
      ORDER BY recorded_at ASC, platform ASC;
    `;
  }

  const result = await query(sql, values);
  return { product_id: productId, history: result.rows };
}

/**
 * Lowest current price per category (l1) across all platforms.
 * @returns {Promise<object[]>}
 */
export async function lowestPricePerCategory() {
  const sql = `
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
    ORDER BY category;
  `;
  const result = await query(sql);
  return result.rows;
}

/**
 * Products created within the last N days (new arrivals feed).
 * @param {number} [days=7]
 * @returns {Promise<object[]>}
 */
export async function newArrivals(days = 7) {
  const sql = `
    SELECT id, product_id, title, brand, category, attributes, platforms,
      enrichment_status, created_at,
      (SELECT MIN((p->>'price')::numeric)::float FROM jsonb_array_elements(platforms) p) AS best_price
    FROM products
    WHERE created_at >= NOW() - ($1 || ' days')::interval
    ORDER BY created_at DESC
    LIMIT 10;
  `;
  const result = await query(sql, [String(days)]);
  return result.rows;
}

/**
 * Biggest price drops in the last 24 hours (vs. the previous recorded price).
 * @returns {Promise<object[]>}
 */
export async function biggestPriceDrops24h() {
  const sql = `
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
    LIMIT 10;
  `;
  const result = await query(sql);
  return result.rows;
}

/**
 * Products currently out of stock on at least one platform, with the last date
 * they were available there.
 * @returns {Promise<object[]>}
 */
export async function outOfStockAlerts() {
  const sql = `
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
    LIMIT 15;
  `;
  const result = await query(sql);
  return result.rows;
}
