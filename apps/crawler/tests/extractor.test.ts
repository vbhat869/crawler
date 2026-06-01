import { describe, it, expect } from 'vitest';
import { extractField } from '../src/core/extractor.js';
import { amazonConfig } from '../src/config/sites/amazon.js';
import { booksConfig } from '../src/config/sites/books.js';

/** Minimal fake element mimicking Playwright's ElementHandle text/attr API. */
function fakeEl(opts: { text?: string; attrs?: Record<string, string> }) {
  return {
    textContent: async () => opts.text ?? null,
    getAttribute: async (name: string) => opts.attrs?.[name] ?? null,
  };
}

/** Fake "scope" with a `$` resolver backed by a css->element map. */
function fakeScope(map: Record<string, ReturnType<typeof fakeEl>>) {
  return {
    $: async (css: string) => map[css] ?? null,
  } as unknown as Parameters<typeof extractField>[0];
}

describe('extractField selector + ::attr() parsing', () => {
  it('reads textContent for a plain selector', async () => {
    const scope = fakeScope({ '#productTitle': fakeEl({ text: '  Nike Air Max  ' }) });
    expect(await extractField(scope, '#productTitle')).toBe('Nike Air Max');
  });

  it('reads an attribute when ::attr() is used', async () => {
    const scope = fakeScope({ 'p.star-rating': fakeEl({ attrs: { class: 'star-rating Three' } }) });
    expect(await extractField(scope, 'p.star-rating::attr(class)')).toBe('star-rating Three');
  });

  it('returns null when the element is missing', async () => {
    expect(await extractField(fakeScope({}), '#nope')).toBeNull();
  });
});

describe('site price/rating/count parsers', () => {
  it('parses Amazon INR price, rating and count', () => {
    expect(amazonConfig.extraction.priceParser('₹2,499')).toBe(2499);
    expect(amazonConfig.extraction.ratingParser('4.3 out of 5 stars')).toBeCloseTo(4.3);
    expect(amazonConfig.extraction.countParser('1,842 ratings')).toBe(1842);
  });

  it('parses books GBP price and star-word rating', () => {
    expect(booksConfig.extraction.priceParser('£51.77')).toBeCloseTo(51.77);
    expect(booksConfig.extraction.ratingParser('star-rating Three')).toBe(3);
    expect(booksConfig.extraction.ratingParser('star-rating Five')).toBe(5);
  });
});
