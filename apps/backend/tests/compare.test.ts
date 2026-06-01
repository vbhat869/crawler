import { describe, test, expect } from 'vitest';
import { computeComparison } from '../src/services/compareService.js';
import type { Product, PlatformEntry } from '../src/types/domain.js';

/** Build a minimal platform-entry fixture with the nested price/rating shape. */
function entry(
  name: PlatformEntry['name'],
  current: number,
  score: number,
  availability: PlatformEntry['availability'],
): Partial<PlatformEntry> {
  return {
    name,
    price: { current, original: current, discount_pct: 0, currency: 'INR' },
    rating: { score, count: 100 },
    availability,
  };
}

/** Build a minimal product fixture. */
function product(id: string, platforms: Partial<PlatformEntry>[]): Product {
  return {
    product_id: id,
    title: `Product ${id}`,
    brand: 'TestBrand',
    platforms: platforms as PlatformEntry[],
  } as Product;
}

describe('computeComparison', () => {
  const products = [
    product('A', [
      entry('amazon', 2299, 4.2, 'in_stock'),
      entry('flipkart', 2499, 4.0, 'in_stock'),
    ]),
    product('B', [
      entry('amazon', 1999, 4.8, 'out_of_stock'),
      entry('flipkart', 2100, 4.5, 'in_stock'),
    ]),
    product('C', [entry('amazon', 4999, 3.9, 'in_stock')]),
  ];

  const { comparison } = computeComparison(products);

  test('finds the lowest price across all platforms', () => {
    expect(comparison.lowest_price).toEqual({ product_id: 'B', platform: 'amazon', price: 1999 });
  });

  test('finds the highest rated product', () => {
    expect(comparison.highest_rated).toEqual({ product_id: 'B', score: 4.8 });
  });

  test('lists products with in-stock availability', () => {
    expect(comparison.best_availability.sort()).toEqual(['A', 'B', 'C']);
  });

  test('computes common platforms across all products', () => {
    // Only amazon is present on every product (C has no flipkart).
    expect(comparison.common_platforms).toEqual(['amazon']);
  });

  test('computes the overall price range', () => {
    expect(comparison.price_range).toEqual({ min: 1999, max: 4999 });
  });
});
