/**
 * Zod schemas for request validation. Routes parse query/body params through
 * these to guarantee shape before hitting the service layer. Inferred TS types
 * are exported alongside each schema.
 */
import { z, type ZodTypeAny } from 'zod';

// `books` maps to books.toscrape.com — a real, crawl-friendly target used by the
// Playwright crawler so the live-crawl demo always produces data.
export const PLATFORMS = ['amazon', 'flipkart', 'books'] as const;
export const CATEGORIES = ['Footwear', 'Electronics', 'Clothing', 'Beauty'] as const;
export const SORT_OPTIONS = ['price_asc', 'price_desc', 'rating', 'newest'] as const;

/** Query params for GET /api/products. */
export const productListQuery = z.object({
  q: z.string().trim().min(1).max(200).optional(),
  category: z.string().trim().optional(),
  brand: z.string().trim().optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  availability: z.enum(['in_stock', 'out_of_stock']).optional(),
  sort: z.enum(SORT_OPTIONS).default('newest'),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});
export type ProductListQuery = z.infer<typeof productListQuery>;

/** Query params for GET /api/products/facets. */
export const facetsQuery = z.object({
  category: z.string().trim().optional(),
});
export type FacetsQuery = z.infer<typeof facetsQuery>;

/** Query params for GET /api/products/compare. */
export const compareQuery = z.object({
  ids: z
    .string()
    .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
    .refine((arr) => arr.length >= 1 && arr.length <= 5, {
      message: 'Provide between 1 and 5 comma-separated product ids',
    }),
});
export type CompareQuery = z.infer<typeof compareQuery>;

/** Query params for GET /api/products/:id/price-history. */
export const priceHistoryQuery = z.object({
  platform: z.enum(PLATFORMS).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  granularity: z.enum(['daily', 'weekly']).default('daily'),
});
export type PriceHistoryQuery = z.infer<typeof priceHistoryQuery>;

/** Body for POST /api/crawl/trigger. */
export const crawlTriggerBody = z.object({
  url: z.string().url(),
  platform: z.enum(PLATFORMS),
  crawl_type: z.enum(['full', 'price_only', 'availability']).default('full'),
  priority: z.coerce.number().int().min(1).max(3).default(2),
});
export type CrawlTriggerBody = z.infer<typeof crawlTriggerBody>;

/** Query params for GET /api/crawl/status. */
export const crawlStatusQuery = z.object({
  platform: z.enum(PLATFORMS).optional(),
  status: z.enum(['pending', 'running', 'complete', 'failed', 'dlq']).optional(),
  q: z.string().trim().min(1).max(200).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
});
export type CrawlStatusQuery = z.infer<typeof crawlStatusQuery>;

interface ValidationCarrier extends Error {
  validation?: unknown;
}

/**
 * Parse a value through a zod schema, converting failures into our standard
 * validation error.
 */
export function parseOrThrow<S extends ZodTypeAny>(schema: S, value: unknown): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0]!;
    const path = issue.path.join('.');
    const message = path ? `${path}: ${issue.message}` : issue.message;
    const err: ValidationCarrier = new Error(message);
    err.validation = result.error.issues;
    throw err;
  }
  return result.data;
}
