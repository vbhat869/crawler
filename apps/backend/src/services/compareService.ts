/**
 * Comparison logic. Given a set of products, derive the cross-product insights
 * the dashboard highlights (lowest price, highest rating, etc.).
 */
import { getProductsByIds } from './productService.js';
import { validationError } from '../utils/errors.js';
import type { Product, PlatformEntry, CompareResult, Platform } from '../types/domain.js';

/** Lowest price across all platform entries of a product. */
function lowestPlatformPrice(
  product: Product,
): { product_id: string; platform: Platform; price: number } | null {
  let best: { product_id: string; platform: Platform; price: number } | null = null;
  for (const p of product.platforms || []) {
    const price = Number(p.price?.current);
    if (Number.isFinite(price) && (best === null || price < best.price)) {
      best = { product_id: product.product_id, platform: p.name, price };
    }
  }
  return best;
}

/** Highest rating across all platform entries of a product. */
function highestPlatformRating(product: Product): number | null {
  let best: number | null = null;
  for (const p of product.platforms || []) {
    const rating = Number(p.rating?.score);
    if (Number.isFinite(rating) && (best === null || rating > best)) best = rating;
  }
  return best;
}

/**
 * Pure comparison computation over a list of already-fetched products.
 * Exported separately so it can be unit-tested without a database.
 */
export function computeComparison(products: Product[]): CompareResult {
  // --- lowest price ----------------------------------------------------------
  let lowestPrice: CompareResult['comparison']['lowest_price'] = null;
  for (const product of products) {
    const candidate = lowestPlatformPrice(product);
    if (candidate && (lowestPrice === null || candidate.price < lowestPrice.price)) {
      lowestPrice = candidate;
    }
  }

  // --- highest rated ---------------------------------------------------------
  let highestRated: CompareResult['comparison']['highest_rated'] = null;
  for (const product of products) {
    const score = highestPlatformRating(product);
    if (score !== null && (highestRated === null || score > highestRated.score)) {
      highestRated = { product_id: product.product_id, score };
    }
  }

  // --- best availability (products with at least one in_stock platform) ------
  const bestAvailability = products
    .filter((p) => (p.platforms || []).some((pl: PlatformEntry) => pl.availability === 'in_stock'))
    .map((p) => p.product_id);

  // --- common platforms (present on every compared product) ------------------
  const platformSets = products.map((p) => new Set((p.platforms || []).map((pl) => pl.name)));
  const commonPlatforms = [...(platformSets[0] || [])].filter((plat) =>
    platformSets.every((s) => s.has(plat)),
  );

  // --- overall price range ---------------------------------------------------
  const allPrices = products.flatMap((p) =>
    (p.platforms || []).map((pl) => Number(pl.price?.current)).filter(Number.isFinite),
  );
  const priceRange =
    allPrices.length > 0
      ? { min: Math.min(...allPrices), max: Math.max(...allPrices) }
      : { min: null, max: null };

  return {
    products,
    comparison: {
      lowest_price: lowestPrice,
      highest_rated: highestRated,
      best_availability: bestAvailability,
      common_platforms: commonPlatforms,
      price_range: priceRange,
    },
  };
}

/** Compare up to 5 products by id: fetch from DB then compute insights. */
export async function compareProducts(ids: string[]): Promise<CompareResult> {
  if (ids.length > 5) {
    throw validationError('You can compare at most 5 products at once');
  }

  const found = await getProductsByIds(ids);
  // Preserve the caller-supplied order and drop any ids that did not resolve.
  const byId = new Map(found.map((p) => [p.product_id, p]));
  const products = ids.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));

  if (products.length === 0) {
    throw validationError('None of the supplied product ids were found');
  }

  return computeComparison(products);
}
