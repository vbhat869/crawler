/**
 * Seed PostgreSQL with realistic demo data:
 *   - 50 products across Footwear / Electronics / Clothing / Beauty
 *   - 6 months (180 days) of daily price history per product per platform
 *   - 20 crawl jobs with a mix of statuses
 *   - product_mappings linking the same product across platforms (dedup output)
 *
 * Run inside the backend container:  node scripts/seed.js
 */
import { faker } from '@faker-js/faker';
import pg from 'pg';
import { config } from '../src/config/index.js';

const { Pool } = pg;
const pool = new Pool({ connectionString: config.database.connectionString });

const PLATFORMS = ['amazon', 'flipkart', 'myntra'];
const HISTORY_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;

const round2 = (n) => Math.round(n * 100) / 100;
const pad = (n, width) => String(n).padStart(width, '0');
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randBetween = (min, max) => min + Math.random() * (max - min);

const COLORS = ['Black', 'White', 'Navy', 'Gray', 'Red', 'Blue', 'Green', 'Beige', 'Pink', 'Maroon'];
const COLOR_ABBREV = { Black: 'Blk', White: 'Wht', Navy: 'Nvy', Gray: 'Gry', Red: 'Rd', Blue: 'Blu', Green: 'Grn', Pink: 'Pnk', Maroon: 'Mrn', Beige: 'Bge' };

/**
 * Catalog templates. `price` is the rough INR centre price; per-platform prices
 * vary ±5-15% around it.
 */
const CATALOG = [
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

/** Choose an enrichment status with the required distribution. */
function pickEnrichmentStatus() {
  const r = Math.random();
  if (r < 0.8) return 'complete';
  if (r < 0.95) return 'partial';
  return 'pending';
}

/** Produce a deliberately messy, platform-specific title for dedup testing. */
function variantTitle(platform, brand, model, color, l3, gender) {
  const abbrevColor = COLOR_ABBREV[color] || color;
  switch (platform) {
    case 'amazon':
      return `${brand} ${model} ${color}`;
    case 'flipkart':
      // Noisy: abbreviations, extra keywords, no model spacing.
      return `${brand} ${model.replace(/\s+/g, '')} ${l3} ${abbrevColor} ${gender}`.trim();
    case 'myntra':
      return `${brand} ${gender} ${color} ${model} ${l3}`.trim();
    default:
      return `${brand} ${model} ${color}`;
  }
}

/**
 * Generate a 180-day daily price series with weekly drift and occasional sales.
 * @returns {{ price: number, original_price: number, availability: string }[]}
 */
function generatePriceSeries(centrePrice) {
  const series = [];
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
    const availability = Math.random() < 0.03 ? 'out_of_stock' : 'in_stock';
    series.push({ price: round2(effective), original_price: round2(base), availability });
  }
  return series;
}

async function main() {
  const client = await pool.connect();
  try {
    console.log('==> Clearing existing data');
    await client.query('TRUNCATE products, price_history, crawl_jobs, product_mappings RESTART IDENTITY');

    const priceRows = [];
    const mappingRows = [];

    console.log(`==> Generating ${CATALOG.length} products with ${HISTORY_DAYS} days of history`);

    for (let idx = 0; idx < CATALOG.length; idx++) {
      const [brand, model, l1, l2, l3, centre, material, gender, sizeType] = CATALOG[idx];
      const productId = `PRD${pad(idx + 1, 5)}`;
      const color = pick(COLORS);
      const canonicalTitle = `${brand} ${model} ${color}`;

      const platformCount = 2 + Math.floor(Math.random() * 2); // 2 or 3
      const chosenPlatforms = faker.helpers.arrayElements(PLATFORMS, platformCount);

      const platforms = [];
      // Force-flag a handful of products for guaranteed demo signals.
      const forceDropToday = idx % 7 === 3; // ~7 products
      const forceOosToday = idx % 11 === 5; // ~4 products

      for (const platform of chosenPlatforms) {
        const platformCentre = round2(centre * randBetween(0.9, 1.1)); // ±10% per platform
        const series = generatePriceSeries(platformCentre);

        if (forceDropToday) {
          const last = series.length - 1;
          series[last] = {
            price: round2(series[last - 1].price * 0.75), // 25% drop today
            original_price: series[last - 1].original_price,
            availability: 'in_stock',
          };
        }
        if (forceOosToday) {
          series[series.length - 1].availability = 'out_of_stock';
        }

        // Emit a price_history row per day.
        for (let d = 0; d < series.length; d++) {
          const recordedAt = new Date(Date.now() - (HISTORY_DAYS - 1 - d) * DAY_MS);
          recordedAt.setHours(12, 0, 0, 0);
          priceRows.push([
            productId,
            platform,
            series[d].price,
            series[d].original_price,
            'INR',
            series[d].availability,
            recordedAt.toISOString(),
          ]);
        }

        const current = series[series.length - 1];
        const sku = `${platform.slice(0, 3).toUpperCase()}-${productId}-${faker.string.alphanumeric(6).toUpperCase()}`;
        platforms.push({
          platform,
          platform_sku: sku,
          url: `https://www.${platform}.com/product/${sku}`,
          title: variantTitle(platform, brand, model, color, l3, gender),
          price: current.price,
          original_price: current.original_price,
          currency: 'INR',
          rating: round2(randBetween(3.2, 4.9)),
          review_count: faker.number.int({ min: 50, max: 5000 }),
          availability: current.availability,
          last_crawled_at: new Date(Date.now() - faker.number.int({ min: 0, max: 6 }) * 3600 * 1000).toISOString(),
        });

        // Dedup mapping: every platform listing maps back to this master product.
        const method = pick(['exact', 'fuzzy', 'embedding']);
        const confidence =
          method === 'exact' ? 1.0 : round2(randBetween(0.82, 0.98));
        mappingRows.push([productId, platform, sku, method, confidence, method === 'exact']);
      }

      // Build size/color variants for footwear & clothing.
      let variants = [];
      if (l1 === 'Footwear') {
        variants = [40, 41, 42, 43, 44].map((sz) => ({
          size: String(sz),
          size_type: 'EU',
          color,
          in_stock: Math.random() > 0.2,
        }));
      } else if (l1 === 'Clothing') {
        variants = ['S', 'M', 'L', 'XL'].map((sz) => ({
          size: sz,
          size_type: 'alpha',
          color,
          in_stock: Math.random() > 0.2,
        }));
      }

      const attributes = {
        color: [color],
        material,
        gender,
        size_type: sizeType,
      };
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
          // New arrivals: a few products created within the last 7 days.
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
async function bulkInsertPriceHistory(client, rows) {
  const CHUNK = 500;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const values = [];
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

/** Seed 20 crawl jobs: 5 pending, 8 complete, 4 running, 3 failed. */
async function seedCrawlJobs(client) {
  const plan = [
    ...Array(5).fill('pending'),
    ...Array(8).fill('complete'),
    ...Array(4).fill('running'),
    ...Array(3).fill('failed'),
  ];

  for (const status of plan) {
    const platform = pick(PLATFORMS);
    const createdAt = new Date(Date.now() - faker.number.int({ min: 0, max: 72 }) * 3600 * 1000);
    let startedAt = null;
    let completedAt = null;
    let errorMessage = null;
    let retryCount = 0;

    if (status === 'complete') {
      startedAt = new Date(createdAt.getTime() + 5000);
      completedAt = new Date(startedAt.getTime() + faker.number.int({ min: 8, max: 60 }) * 1000);
    } else if (status === 'running') {
      startedAt = new Date(createdAt.getTime() + 5000);
    } else if (status === 'failed') {
      startedAt = new Date(createdAt.getTime() + 5000);
      retryCount = faker.number.int({ min: 1, max: 3 });
      errorMessage = pick([
        'Timeout while fetching product page',
        'HTTP 503 from upstream',
        'Selector not found: price block',
        'Blocked by anti-bot challenge',
      ]);
    }

    await client.query(
      `INSERT INTO crawl_jobs
         (url, platform, crawl_type, priority, status, retry_count, error_message,
          started_at, completed_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        `https://www.${platform}.com/product/${faker.string.alphanumeric(10)}`,
        platform,
        pick(['full', 'price', 'availability']),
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
