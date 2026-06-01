/**
 * Platform-agnostic extraction. Reads fields using the site config's selectors.
 *
 * Selector syntax supports an optional attribute suffix, Scrapy-style:
 *   "#landingImage::attr(src)"   -> element.getAttribute('src')
 *   "p.star-rating::attr(class)" -> element.getAttribute('class')
 *   "#productTitle"              -> element.textContent
 *
 * A "scope" is anything queryable — a Playwright Page (detail-page scrape) or an
 * ElementHandle (listing-card scrape). Both expose `$(selector)`.
 */
import type { Page, ElementHandle } from 'playwright';
import type { ExtractionResult, SiteConfig } from '../types/index.js';

type Scope = Pick<Page, '$'> | ElementHandle;

const ATTR_RE = /^(.*)::attr\(([^)]+)\)$/;

/** Resolve one field from a scope using a (possibly attribute-suffixed) selector. */
export async function extractField(scope: Scope, selector: string): Promise<string | null> {
  const match = ATTR_RE.exec(selector);
  const css = match ? match[1]!.trim() : selector;
  const attr = match ? match[2]!.trim() : null;
  try {
    const el = await (scope as Page).$(css);
    if (!el) return null;
    const raw = attr ? await el.getAttribute(attr) : await el.textContent();
    return raw != null ? raw.trim() : null;
  } catch {
    return null;
  }
}

/** Extract a full product record from a scope using the site's selectors + parsers. */
export async function extractProductData(
  scope: Scope,
  config: SiteConfig,
): Promise<Omit<ExtractionResult, 'url' | 'platform'>> {
  const { selectors, extraction } = config;

  const [
    title,
    priceText,
    originalPriceText,
    ratingText,
    ratingCountText,
    availabilityText,
    imageUrl,
  ] = await Promise.all([
    extractField(scope, selectors.title),
    extractField(scope, selectors.price),
    extractField(scope, selectors.originalPrice),
    extractField(scope, selectors.rating),
    extractField(scope, selectors.ratingCount),
    extractField(scope, selectors.availability),
    extractField(scope, selectors.image),
  ]);

  const price = priceText ? safeParse(() => extraction.priceParser(priceText)) : null;
  const originalPrice = originalPriceText
    ? safeParse(() => extraction.priceParser(originalPriceText))
    : null;
  const rating = ratingText ? safeParse(() => extraction.ratingParser(ratingText)) : null;
  const ratingCount = ratingCountText
    ? safeParse(() => extraction.countParser(ratingCountText))
    : null;

  const inStock = availabilityText
    ? availabilityText.toLowerCase().includes('in stock') ||
      availabilityText.toLowerCase().includes('available')
    : true;

  return {
    title,
    price,
    originalPrice,
    rating,
    ratingCount,
    availability: inStock ? 'in_stock' : 'out_of_stock',
    imageUrl: imageUrl ?? null,
  };
}

/** Run a parser, returning null instead of NaN/throwing. */
function safeParse(fn: () => number): number | null {
  try {
    const n = fn();
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}
