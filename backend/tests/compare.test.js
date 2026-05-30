import { jest } from '@jest/globals';
import { computeComparison } from '../src/services/compareService.js';

/** Build a minimal product fixture. */
function product(id, platforms) {
  return { product_id: id, title: `Product ${id}`, brand: 'TestBrand', platforms };
}

describe('computeComparison', () => {
  const products = [
    product('A', [
      { platform: 'amazon', price: 2299, rating: 4.2, availability: 'in_stock' },
      { platform: 'flipkart', price: 2499, rating: 4.0, availability: 'in_stock' },
    ]),
    product('B', [
      { platform: 'amazon', price: 1999, rating: 4.8, availability: 'out_of_stock' },
      { platform: 'flipkart', price: 2100, rating: 4.5, availability: 'in_stock' },
    ]),
    product('C', [
      { platform: 'amazon', price: 4999, rating: 3.9, availability: 'in_stock' },
    ]),
  ];

  const { comparison } = computeComparison(products);

  test('finds the lowest price across all platforms', () => {
    expect(comparison.lowest_price).toEqual({
      product_id: 'B',
      platform: 'amazon',
      price: 1999,
    });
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
