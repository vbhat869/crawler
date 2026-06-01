/** Shared domain types for the catalog API. */

export type Platform = 'amazon' | 'flipkart' | 'books';
export type Availability = 'in_stock' | 'out_of_stock' | 'limited' | 'unknown';

/**
 * A single platform listing embedded in a product's `platforms` array.
 * Nested `price`/`rating` objects mirror the shared catalog contract
 * (`@rubick/shared`). `title` is an optional crawl-time extra (platform-specific
 * titles power the dedup demo) and is not part of the canonical contract.
 */
export interface PlatformEntry {
  name: Platform;
  external_id: string;
  url: string;
  title?: string;
  price: {
    current: number;
    original: number;
    discount_pct: number;
    currency: string;
  };
  availability: Availability;
  rating: {
    score: number;
    count: number;
  };
  seller: string;
  last_crawled_at: string;
}

export interface Category {
  l1: string;
  l2?: string;
  l3?: string;
}

export interface ProductAttributes {
  color?: string[];
  material?: string;
  gender?: string;
  size_type?: string;
  [key: string]: unknown;
}

export interface Variant {
  size: string;
  size_type: string;
  color: string;
  in_stock: boolean;
}

/** A normalised master product as returned by the API. */
export interface Product {
  id: number;
  product_id: string;
  title: string;
  brand: string;
  category: Category;
  attributes: ProductAttributes;
  platforms: PlatformEntry[];
  variants: Variant[];
  images: string[];
  enrichment_status: string;
  confidence_scores: Record<string, number>;
  best_price: number | null;
  best_rating: number | null;
  created_at: string;
  updated_at: string;
}

export interface Pagination {
  next_cursor: string | null;
  has_more: boolean;
  total: number;
}

export interface PagedResult<T> {
  data: T[];
  pagination: Pagination;
}

/** Opaque keyset-pagination cursor payload. */
export interface CursorPayload {
  value: unknown;
  id: number;
}

export interface ComparisonInsights {
  lowest_price: { product_id: string; platform: Platform; price: number } | null;
  highest_rated: { product_id: string; score: number } | null;
  best_availability: string[];
  common_platforms: string[];
  price_range: { min: number | null; max: number | null };
}

export interface CompareResult {
  products: Product[];
  comparison: ComparisonInsights;
}

export interface PriceHistoryPoint {
  date: string;
  platform: string;
  price: number;
  availability: string;
}

export interface CrawlJob {
  job_id: string;
  url: string;
  platform: string;
  crawl_type: string;
  priority: number;
  status: string;
  retry_count: number;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  duration_seconds: number | null;
  result_product_id: string | null;
  result_old_price: number | null;
  result_new_price: number | null;
}

export interface CrawlStats {
  total: number;
  success_rate: number;
  avg_duration_seconds: number;
  dlq_count: number;
}
