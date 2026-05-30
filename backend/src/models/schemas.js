/**
 * Zod schemas for request validation. Routes parse query/body params through
 * these to guarantee shape before hitting the service layer.
 */
import { z } from 'zod';

export const PLATFORMS = ['amazon', 'flipkart', 'myntra'];
export const CATEGORIES = ['Footwear', 'Electronics', 'Clothing', 'Beauty'];
export const SORT_OPTIONS = ['price_asc', 'price_desc', 'rating', 'newest'];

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

/** Query params for GET /api/products/compare. */
export const compareQuery = z.object({
  ids: z
    .string()
    .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
    .refine((arr) => arr.length >= 1 && arr.length <= 5, {
      message: 'Provide between 1 and 5 comma-separated product ids',
    }),
});

/** Query params for GET /api/products/:id/price-history. */
export const priceHistoryQuery = z.object({
  platform: z.enum(PLATFORMS).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  granularity: z.enum(['daily', 'weekly']).default('daily'),
});

/** Body for POST /api/crawl/trigger. */
export const crawlTriggerBody = z.object({
  url: z.string().url(),
  platform: z.enum(PLATFORMS),
  crawl_type: z.enum(['full', 'price', 'availability']).default('full'),
  priority: z.coerce.number().int().min(1).max(3).default(2),
});

/** Query params for GET /api/crawl/status. */
export const crawlStatusQuery = z.object({
  platform: z.enum(PLATFORMS).optional(),
  status: z.enum(['pending', 'running', 'complete', 'failed']).optional(),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

/**
 * Parse a value through a zod schema, converting failures into our standard
 * validation error.
 * @template T
 * @param {import('zod').ZodSchema<T>} schema
 * @param {unknown} value
 * @returns {T}
 */
export function parseOrThrow(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue.path.join('.');
    const message = path ? `${path}: ${issue.message}` : issue.message;
    const err = new Error(message);
    err.validation = result.error.issues;
    throw err;
  }
  return result.data;
}
