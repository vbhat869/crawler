/**
 * Redis pub/sub channel names shared across the crawl worker, the real crawler,
 * and the SSE routes. Kept in a standalone module so importing a channel name
 * never drags in the worker/crawler (which would create import cycles).
 */

/** Live price-change events (consumed by GET /api/stream/prices). */
export const PRICE_CHANNEL = 'price:alerts';

/** Crawl job lifecycle changes (consumed by GET /api/crawl/stream). */
export const CRAWL_CHANNEL = 'crawl:events';
