/**
 * Continuous price simulator (real data pipeline for the SSE demo).
 *
 * Every PRICE_TICK_MS it:
 *   1. Picks a random product + one of its platform entries
 *   2. Generates a realistic price change (±1–5%)
 *   3. Writes a new row to price_history
 *   4. Updates the product's platforms JSONB (current price + last_crawled_at)
 *   5. Publishes a PriceChangeEvent to the Redis `price:alerts` channel
 *
 * GET /api/stream/prices subscribes to that channel, so the dashboard shows
 * actual changing data — not a fake animation. Run as:
 *   npx tsx scripts/simulate-prices.ts
 */
import { query, pool, closePool } from '../src/db/postgres.js';
import { redis, closeRedis } from '../src/db/redis.js';
import { PRICE_CHANNEL } from '../src/services/channels.js';

const TICK_MS = Number(process.env.PRICE_TICK_MS ?? 10000);

interface PlatformEntry {
  name: string;
  price: {
    current: number;
    original: number;
    discount_pct: number;
    currency: string;
  };
  availability: string;
  last_crawled_at: string;
  [key: string]: unknown;
}

interface ProductRow {
  product_id: string;
  platforms: PlatformEntry[];
}

let running = true;

/** Pick a random element from a non-empty array. */
function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

/** Run one simulation tick: mutate one platform price for one product. */
async function tick(): Promise<void> {
  const res = await query<ProductRow>(
    `SELECT product_id, platforms
     FROM products
     WHERE jsonb_array_length(platforms) > 0
     ORDER BY RANDOM()
     LIMIT 1`,
  );
  const product = res.rows[0];
  if (!product) return;

  const platforms = product.platforms;
  const idx = Math.floor(Math.random() * platforms.length);
  const entry = platforms[idx]!;
  const oldPrice = Number(entry.price?.current);
  if (!Number.isFinite(oldPrice) || oldPrice <= 0) return;

  // ±1–5% move, biased slightly toward drops for a livelier "deals" feel.
  const pct = (1 + Math.random() * 4) / 100;
  const direction = Math.random() < 0.55 ? -1 : 1;
  const newPrice = Math.max(1, Math.round(oldPrice * (1 + direction * pct)));
  const changePct = Number((((newPrice - oldPrice) / oldPrice) * 100).toFixed(2));

  const original = Number(entry.price?.original) || newPrice;
  const discountPct = original > newPrice ? Number((((original - newPrice) / original) * 100).toFixed(2)) : 0;
  const updatedEntry: PlatformEntry = {
    ...entry,
    price: { ...entry.price, current: newPrice, discount_pct: discountPct },
    last_crawled_at: new Date().toISOString(),
  };
  const updatedPlatforms = platforms.map((p, i) => (i === idx ? updatedEntry : p));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE products SET platforms = $2::jsonb, updated_at = NOW() WHERE product_id = $1`,
      [product.product_id, JSON.stringify(updatedPlatforms)],
    );
    await client.query(
      `INSERT INTO price_history (product_id, platform, price, original_price, currency, availability, recorded_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
      [
        product.product_id,
        entry.name,
        newPrice,
        entry.price?.original ?? null,
        entry.price?.currency ?? 'INR',
        entry.availability ?? 'in_stock',
      ],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  const event = {
    product_id: product.product_id,
    platform: entry.name,
    old_price: oldPrice,
    new_price: newPrice,
    change_pct: changePct,
    timestamp: new Date().toISOString(),
  };
  await redis.publish(PRICE_CHANNEL, JSON.stringify(event));
  // eslint-disable-next-line no-console
  console.log(
    `[simulate-prices] ${product.product_id} ${entry.name} ${oldPrice} → ${newPrice} (${changePct}%)`,
  );
}

async function main(): Promise<void> {
  // eslint-disable-next-line no-console
  console.log(`[simulate-prices] starting, tick every ${TICK_MS}ms`);
  while (running) {
    try {
      await tick();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[simulate-prices] tick failed:', err instanceof Error ? err.message : err);
    }
    await new Promise((resolve) => setTimeout(resolve, TICK_MS));
  }
}

async function shutdown(): Promise<void> {
  running = false;
  await Promise.allSettled([closePool(), closeRedis()]);
  process.exit(0);
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

void main();
