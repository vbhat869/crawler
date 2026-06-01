/**
 * Seed PostgreSQL with realistic demo data:
 *   - 50 products across Footwear / Electronics / Clothing / Beauty
 *   - 6 months (180 days) of daily price history per product per platform
 *   - 20 crawl jobs with a mix of statuses
 *   - product_mappings linking the same product across platforms (dedup output)
 *
 * Run inside the backend container:  npm run seed  (tsx scripts/seed.ts)
 */
import { faker } from '@faker-js/faker';
import pg, { type PoolClient } from 'pg';
import { config } from '../src/config/index.js';

const { Pool } = pg;
const pool = new Pool({ connectionString: config.database.connectionString });

const PLATFORMS = ['amazon', 'flipkart'] as const;
const HISTORY_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;

const round2 = (n: number): number => Math.round(n * 100) / 100;
const pad = (n: number, width: number): string => String(n).padStart(width, '0');
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)]!;
const randBetween = (min: number, max: number): number => min + Math.random() * (max - min);

const COLORS = ['Black', 'White', 'Navy', 'Gray', 'Red', 'Blue', 'Green', 'Beige', 'Pink', 'Maroon'];
const COLOR_ABBREV: Record<string, string> = {
  Black: 'Blk', White: 'Wht', Navy: 'Nvy', Gray: 'Gry', Red: 'Rd',
  Blue: 'Blu', Green: 'Grn', Pink: 'Pnk', Maroon: 'Mrn', Beige: 'Bge',
};

/** [brand, model, l1, l2, l3, centrePriceINR, material, gender, sizeType] */
type CatalogEntry = [string, string, string, string, string, number, string, string, string];

const CATALOG: CatalogEntry[] = [
  // ---- Footwear (15) -------------------------------------------------------
  ['Nike', 'Air Max 270', 'Footwear', 'Sneakers', 'Lifestyle', 12995, 'mesh', 'Unisex', 'EU'],
  ['Nike', 'Air Force 1', 'Footwear', 'Sneakers', 'Lifestyle', 7495, 'leather', 'Unisex', 'EU'],
  ['Nike', 'Pegasus 40', 'Footwear', 'Sneakers', 'Running Shoes', 11295, 'mesh', 'Men', 'EU'],
  ['Nike', 'Revolution 6', 'Footwear', 'Sneakers', 'Running Shoes', 3495, 'mesh', 'Women', 'EU'],
  ['Nike', 'Blazer Mid 77', 'Footwear', 'Sneakers', 'Casual', 8295, 'suede', 'Men', 'EU'],
  ['Adidas', 'Ultraboost 22', 'Footwear', 'Sneakers', 'Running Shoes', 17999, 'mesh', 'Men', 'EU'],
  ['Adidas', 'Superstar', 'Footwear', 'Sneakers', 'Casual', 8999, 'leather', 'Unisex', 'EU'],
  ['Adidas', 'Stan Smith', 'Footwear', 'Sneakers', 'Casual', 7999, 'leather', 'Unisex', 'EU'],
  ['Adidas', 'Galaxy 6', 'Footwear', 'Sneakers', 'Running Shoes', 4499, 'mesh', 'Women', 'EU'],
  ['Adidas', 'NMD R1', 'Footwear', 'Sneakers', 'Lifestyle', 14999, 'mesh', 'Unisex', 'EU'],
  ['Puma', 'RS-X', 'Footwear', 'Sneakers', 'Lifestyle', 8999, 'synthetic', 'Unisex', 'EU'],
  ['Puma', 'Suede Classic', 'Footwear', 'Sneakers', 'Casual', 5499, 'suede', 'Men', 'EU'],
  ['Puma', 'Future Rider', 'Footwear', 'Sneakers', 'Lifestyle', 6999, 'mesh', 'Unisex', 'EU'],
  ['Puma', 'Velocity Nitro 2', 'Footwear', 'Sneakers', 'Running Shoes', 9999, 'mesh', 'Women', 'EU'],
  ['Puma', 'Smash V2', 'Footwear', 'Sneakers', 'Casual', 3999, 'leather', 'Men', 'EU'],
  // ---- Electronics (15) ----------------------------------------------------
  ['Samsung', 'Galaxy S23', 'Electronics', 'Mobiles', 'Smartphone', 74999, 'glass', 'Unisex', 'NA'],
  ['Samsung', 'Galaxy A54 5G', 'Electronics', 'Mobiles', 'Smartphone', 38999, 'glass', 'Unisex', 'NA'],
  ['Samsung', 'Galaxy Buds2 Pro', 'Electronics', 'Audio', 'Earbuds', 17999, 'plastic', 'Unisex', 'NA'],
  ['Samsung', '25W Travel Charger', 'Electronics', 'Accessories', 'Charger', 1499, 'plastic', 'Unisex', 'NA'],
  ['Samsung', 'Galaxy Watch6', 'Electronics', 'Wearables', 'Smartwatch', 28999, 'aluminium', 'Unisex', 'NA'],
  ['Apple', 'iPhone 14', 'Electronics', 'Mobiles', 'Smartphone', 69999, 'glass', 'Unisex', 'NA'],
  ['Apple', 'iPhone 13', 'Electronics', 'Mobiles', 'Smartphone', 54999, 'glass', 'Unisex', 'NA'],
  ['Apple', 'AirPods Pro 2', 'Electronics', 'Audio', 'Earbuds', 24999, 'plastic', 'Unisex', 'NA'],
  ['Apple', '20W USB-C Charger', 'Electronics', 'Accessories', 'Charger', 1899, 'plastic', 'Unisex', 'NA'],
  ['Apple', 'AirPods 3', 'Electronics', 'Audio', 'Earbuds', 18999, 'plastic', 'Unisex', 'NA'],
  ['OnePlus', '11 5G', 'Electronics', 'Mobiles', 'Smartphone', 56999, 'glass', 'Unisex', 'NA'],
  ['OnePlus', 'Nord CE 3', 'Electronics', 'Mobiles', 'Smartphone', 26999, 'glass', 'Unisex', 'NA'],
  ['OnePlus', 'Buds Pro 2', 'Electronics', 'Audio', 'Earbuds', 11999, 'plastic', 'Unisex', 'NA'],
  ['OnePlus', 'Warp Charge 65W', 'Electronics', 'Accessories', 'Charger', 2499, 'plastic', 'Unisex', 'NA'],
  ['OnePlus', '10R 5G', 'Electronics', 'Mobiles', 'Smartphone', 34999, 'glass', 'Unisex', 'NA'],
  // ---- Clothing (10) -------------------------------------------------------
  ["Levi's", '511 Slim Jeans', 'Clothing', 'Bottomwear', 'Jeans', 3499, 'denim', 'Men', 'alpha'],
  ["Levi's", '501 Original Jeans', 'Clothing', 'Bottomwear', 'Jeans', 4299, 'denim', 'Men', 'alpha'],
  ["Levi's", 'Trucker Jacket', 'Clothing', 'Topwear', 'Jacket', 5999, 'denim', 'Unisex', 'alpha'],
  ['H&M', 'Slim Fit T-Shirt', 'Clothing', 'Topwear', 'T-Shirt', 799, 'cotton', 'Men', 'alpha'],
  ['H&M', 'Cotton Hoodie', 'Clothing', 'Topwear', 'Hoodie', 1999, 'cotton', 'Unisex', 'alpha'],
  ['H&M', 'Denim Jacket', 'Clothing', 'Topwear', 'Jacket', 2999, 'denim', 'Women', 'alpha'],
  ['Zara', 'Oxford Shirt', 'Clothing', 'Topwear', 'Shirt', 2590, 'cotton', 'Men', 'alpha'],
  ['Zara', 'Skinny Jeans', 'Clothing', 'Bottomwear', 'Jeans', 2990, 'denim', 'Women', 'alpha'],
  ['Zara', 'Bomber Jacket', 'Clothing', 'Topwear', 'Jacket', 4990, 'polyester', 'Men', 'alpha'],
  ['Zara', 'Knit Sweater', 'Clothing', 'Topwear', 'Sweater', 3290, 'wool', 'Women', 'alpha'],
  // ---- Beauty (10) ---------------------------------------------------------
  ["L'Oreal", 'Color Riche Lipstick', 'Beauty', 'Makeup', 'Lipstick', 999, 'NA', 'Women', 'ml'],
  ["L'Oreal", 'True Match Foundation', 'Beauty', 'Makeup', 'Foundation', 1099, 'NA', 'Women', 'ml'],
  ["L'Oreal", 'Revitalift Moisturiser', 'Beauty', 'Skincare', 'Moisturiser', 849, 'NA', 'Unisex', 'ml'],
  ['Maybelline', 'SuperStay Lipstick', 'Beauty', 'Makeup', 'Lipstick', 699, 'NA', 'Women', 'ml'],
  ['Maybelline', 'Fit Me Foundation', 'Beauty', 'Makeup', 'Foundation', 549, 'NA', 'Women', 'ml'],
  ['Maybelline', 'Lash Sensational Mascara', 'Beauty', 'Makeup', 'Mascara', 649, 'NA', 'Women', 'ml'],
  ['Lakme', '9to5 Lipstick', 'Beauty', 'Makeup', 'Lipstick', 525, 'NA', 'Women', 'ml'],
  ['Lakme', 'Absolute Foundation', 'Beauty', 'Makeup', 'Foundation', 899, 'NA', 'Women', 'ml'],
  ['Lakme', 'Peach Milk Moisturiser', 'Beauty', 'Skincare', 'Moisturiser', 299, 'NA', 'Unisex', 'ml'],
  ['Lakme', 'Eyeconic Kajal', 'Beauty', 'Makeup', 'Kajal', 250, 'NA', 'Women', 'ml'],
];

interface PricePoint {
  price: number;
  original_price: number;
  availability: 'in_stock' | 'out_of_stock';
}

/** Choose an enrichment status with the required distribution. */
function pickEnrichmentStatus(): string {
  const r = Math.random();
  if (r < 0.8) return 'complete';
  if (r < 0.95) return 'partial';
  return 'pending';
}

/** Produce a deliberately messy, platform-specific title for dedup testing. */
function variantTitle(
  platform: string,
  brand: string,
  model: string,
  color: string,
  l3: string,
  gender: string,
): string {
  const abbrevColor = COLOR_ABBREV[color] || color;
  switch (platform) {
    case 'amazon':
      return `${brand} ${model} ${color}`;
    case 'flipkart':
      return `${brand} ${model.replace(/\s+/g, '')} ${l3} ${abbrevColor} ${gender}`.trim();
    default:
      return `${brand} ${model} ${color}`;
  }
}

/** Generate a 180-day daily price series with weekly drift and occasional sales. */
function generatePriceSeries(centrePrice: number): PricePoint[] {
  const series: PricePoint[] = [];
  let base = centrePrice;
  let saleDaysLeft = 0;
  let salePrice = base;

  for (let d = 0; d < HISTORY_DAYS; d++) {
    if (d % 7 === 0 && d > 0) {
      base = base * (1 + (Math.random() * 0.04 - 0.02)); // ±2% weekly drift
    }
    if (saleDaysLeft === 0 && Math.random() < 0.03) {
      saleDaysLeft = 3 + Math.floor(Math.random() * 5); // 3-7 day sale
      salePrice = base * (1 - (0.2 + Math.random() * 0.2)); // 20-40% off
    }
    let effective = base;
    if (saleDaysLeft > 0) {
      effective = salePrice;
      saleDaysLeft -= 1;
    }
    const availability: PricePoint['availability'] = Math.random() < 0.03 ? 'out_of_stock' : 'in_stock';
    series.push({ price: round2(effective), original_price: round2(base), availability });
  }
  return series;
}

async function main(): Promise<void> {
  const client = await pool.connect();
  try {
    console.log('==> Clearing existing data');
    await client.query('TRUNCATE products, price_history, crawl_jobs, product_mappings RESTART IDENTITY');

    const priceRows: unknown[][] = [];
    const mappingRows: unknown[][] = [];

    console.log(`==> Generating ${CATALOG.length} products with ${HISTORY_DAYS} days of history`);

    for (let idx = 0; idx < CATALOG.length; idx++) {
      const [brand, model, l1, l2, l3, centre, material, gender, sizeType] = CATALOG[idx]!;
      const productId = `PRD${pad(idx + 1, 5)}`;
      const color = pick(COLORS);
      const canonicalTitle = `${brand} ${model} ${color}`;

      // Every product is listed on both supported marketplaces so the
      // comparison / multi-platform views always have data to work with.
      const chosenPlatforms = [...PLATFORMS];

      const platforms: Record<string, unknown>[] = [];
      const forceDropToday = idx % 7 === 3; // ~7 products
      const forceOosToday = idx % 11 === 5; // ~4 products

      for (const platform of chosenPlatforms) {
        const platformCentre = round2(centre * randBetween(0.9, 1.1)); // ±10% per platform
        const series = generatePriceSeries(platformCentre);

        if (forceDropToday) {
          const last = series.length - 1;
          series[last] = {
            price: round2(series[last - 1]!.price * 0.75), // 25% drop today
            original_price: series[last - 1]!.original_price,
            availability: 'in_stock',
          };
        }
        if (forceOosToday) {
          series[series.length - 1]!.availability = 'out_of_stock';
        }

        for (let d = 0; d < series.length; d++) {
          const recordedAt = new Date(Date.now() - (HISTORY_DAYS - 1 - d) * DAY_MS);
          recordedAt.setHours(12, 0, 0, 0);
          const pt = series[d]!;
          priceRows.push([
            productId, platform, pt.price, pt.original_price, 'INR', pt.availability, recordedAt.toISOString(),
          ]);
        }

        const current = series[series.length - 1]!;
        const sku = `${platform.slice(0, 3).toUpperCase()}-${productId}-${faker.string.alphanumeric(6).toUpperCase()}`;
        const discountPct =
          current.original_price > current.price
            ? round2(((current.original_price - current.price) / current.original_price) * 100)
            : 0;
        platforms.push({
          name: platform,
          external_id: sku,
          url: `https://www.${platform}.com/product/${sku}`,
          title: variantTitle(platform, brand, model, color, l3, gender),
          price: {
            current: current.price,
            original: current.original_price,
            discount_pct: discountPct,
            currency: 'INR',
          },
          availability: current.availability,
          rating: {
            score: round2(randBetween(3.2, 4.9)),
            count: faker.number.int({ min: 50, max: 5000 }),
          },
          seller: `${brand} Official Store`,
          last_crawled_at: new Date(Date.now() - faker.number.int({ min: 0, max: 6 }) * 3600 * 1000).toISOString(),
        });

        const method = pick(['exact', 'fuzzy', 'embedding']);
        const confidence = method === 'exact' ? 1.0 : round2(randBetween(0.82, 0.98));
        mappingRows.push([productId, platform, sku, method, confidence, method === 'exact']);
      }

      let variants: Record<string, unknown>[] = [];
      if (l1 === 'Footwear') {
        variants = [40, 41, 42, 43, 44].map((sz) => ({
          size: String(sz), size_type: 'EU', color, in_stock: Math.random() > 0.2,
        }));
      } else if (l1 === 'Clothing') {
        variants = ['S', 'M', 'L', 'XL'].map((sz) => ({
          size: sz, size_type: 'alpha', color, in_stock: Math.random() > 0.2,
        }));
      }

      const attributes = { color: [color], material, gender, size_type: sizeType };
      const confidenceScores = {
        brand: round2(randBetween(0.85, 0.99)),
        category: round2(randBetween(0.78, 0.96)),
        color: round2(randBetween(0.8, 0.98)),
        material: material === 'NA' ? 0.5 : round2(randBetween(0.75, 0.95)),
      };

      await client.query(
        `INSERT INTO products
           (product_id, title, brand, category, attributes, platforms, variants, images,
            enrichment_status, confidence_scores, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)`,
        [
          productId,
          canonicalTitle,
          brand,
          JSON.stringify({ l1, l2, l3 }),
          JSON.stringify(attributes),
          JSON.stringify(platforms),
          JSON.stringify(variants),
          [`https://placehold.co/400x400?text=${encodeURIComponent(brand)}`],
          pickEnrichmentStatus(),
          JSON.stringify(confidenceScores),
          new Date(Date.now() - faker.number.int({ min: 0, max: 120 }) * DAY_MS).toISOString(),
        ],
      );
    }

    console.log(`==> Bulk inserting ${priceRows.length} price_history rows`);
    await bulkInsertPriceHistory(client, priceRows);

    console.log(`==> Inserting ${mappingRows.length} product_mappings`);
    for (const m of mappingRows) {
      await client.query(
        `INSERT INTO product_mappings (master_id, platform, platform_sku, match_method, confidence, reviewed)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (platform, platform_sku) DO NOTHING`,
        m,
      );
    }

    console.log('==> Inserting 20 crawl jobs');
    await seedCrawlJobs(client);

    console.log('==> Seed complete.');
  } finally {
    client.release();
    await pool.end();
  }
}

/** Insert price history rows in chunks of multi-row VALUES for speed. */
async function bulkInsertPriceHistory(client: PoolClient, rows: unknown[][]): Promise<void> {
  const CHUNK = 500;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const values: unknown[] = [];
    const placeholders = chunk
      .map((row, r) => {
        const base = r * 7;
        values.push(...row);
        return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7})`;
      })
      .join(',');
    await client.query(
      `INSERT INTO price_history
         (product_id, platform, price, original_price, currency, availability, recorded_at)
       VALUES ${placeholders}`,
      values,
    );
  }
}

/**
 * Real search/listing URLs the Playwright crawler can actually navigate. Pending
 * and running seed jobs use these so that on first boot the dedicated crawler
 * service performs genuine crawls and ingests real product data. `books` is a
 * scraping sandbox (no anti-bot defences) so those jobs reliably complete.
 */
const REAL_CRAWL_TARGETS: { url: string; platform: string }[] = [
  { url: 'https://books.toscrape.com/catalogue/page-1.html', platform: 'books' },
  { url: 'https://books.toscrape.com/catalogue/page-2.html', platform: 'books' },
  { url: 'https://www.amazon.in/s?k=nike+shoes', platform: 'amazon' },
  { url: 'https://www.amazon.in/s?k=wireless+earbuds', platform: 'amazon' },
  { url: 'https://www.flipkart.com/search?q=running+shoes', platform: 'flipkart' },
  { url: 'https://www.flipkart.com/search?q=smartphone', platform: 'flipkart' },
];

const HISTORICAL_PLATFORMS = ['amazon', 'flipkart', 'books'] as const;

const FAILURE_MESSAGES = [
  'CAPTCHA detected',
  'HTTP 429 Too Many Requests',
  'Selector .price-block returned null',
  'Navigation timeout of 30000 ms exceeded',
  'net::ERR_CONNECTION_RESET',
];

/**
 * Seed 30 crawl jobs: 8 pending, 12 complete, 5 running, 3 failed, 2 dlq.
 *
 * Pending/running jobs point at real crawler targets so the crawler service
 * processes them for real shortly after startup. Complete/failed/dlq jobs are
 * historical records spread across platforms and the last 48 hours.
 */
async function seedCrawlJobs(client: PoolClient): Promise<void> {
  const plan: string[] = [
    ...Array(8).fill('pending'),
    ...Array(12).fill('complete'),
    ...Array(5).fill('running'),
    ...Array(3).fill('failed'),
    ...Array(2).fill('dlq'),
  ];

  for (const status of plan) {
    const live = status === 'pending' || status === 'running';
    const target = pick(REAL_CRAWL_TARGETS);
    const histPlatform = pick([...HISTORICAL_PLATFORMS]);
    const platform = live ? target.platform : histPlatform;
    const url = live
      ? target.url
      : histPlatform === 'books'
        ? 'https://books.toscrape.com/catalogue/page-3.html'
        : `https://www.${histPlatform}.${histPlatform === 'amazon' ? 'in' : 'com'}/s?k=${faker.commerce.product()}`;
    const createdAt = new Date(Date.now() - faker.number.int({ min: 0, max: 48 }) * 3600 * 1000);
    let startedAt: Date | null = null;
    let completedAt: Date | null = null;
    let errorMessage: string | null = null;
    let retryCount = 0;

    if (status === 'complete') {
      startedAt = new Date(createdAt.getTime() + 5000);
      completedAt = new Date(startedAt.getTime() + faker.number.int({ min: 8, max: 60 }) * 1000);
    } else if (status === 'running') {
      // Recent start so the crawler completes it quickly with a realistic duration.
      startedAt = new Date(Date.now() - 2000);
    } else if (status === 'failed') {
      startedAt = new Date(createdAt.getTime() + 5000);
      completedAt = new Date(startedAt.getTime() + faker.number.int({ min: 5, max: 30 }) * 1000);
      retryCount = faker.number.int({ min: 1, max: 4 });
      errorMessage = pick(FAILURE_MESSAGES);
    } else if (status === 'dlq') {
      startedAt = new Date(createdAt.getTime() + 5000);
      completedAt = new Date(startedAt.getTime() + faker.number.int({ min: 20, max: 90 }) * 1000);
      retryCount = 5;
      errorMessage = `Exhausted retries: ${pick(FAILURE_MESSAGES)}`;
    }

    await client.query(
      `INSERT INTO crawl_jobs
         (url, platform, crawl_type, priority, status, retry_count, error_message,
          started_at, completed_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        url,
        platform,
        pick(['full', 'price_only', 'availability']),
        faker.number.int({ min: 1, max: 3 }),
        status,
        retryCount,
        errorMessage,
        startedAt ? startedAt.toISOString() : null,
        completedAt ? completedAt.toISOString() : null,
        createdAt.toISOString(),
      ],
    );
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
