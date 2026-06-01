/**
 * API contract types mirroring the Fastify backend's domain models.
 * Kept in sync with `backend/src/types/domain.ts`.
 */

export type Platform = 'amazon' | 'flipkart' | 'books';
export type Availability = 'in_stock' | 'out_of_stock' | 'limited' | 'unknown';
export type SortOption = 'newest' | 'price_asc' | 'price_desc' | 'rating';
export type CrawlType = 'full' | 'price' | 'availability';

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
  last_crawled_at: string | null;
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

export type ProductListResponse = PagedResult<Product>;

export interface ProductDetailResponse {
  data: Product;
}

export interface ComparisonInsights {
  lowest_price: { product_id: string; platform: Platform; price: number } | null;
  highest_rated: { product_id: string; score: number } | null;
  best_availability: string[];
  common_platforms: string[];
  price_range: { min: number | null; max: number | null };
}

export interface CompareResponse {
  products: Product[];
  comparison: ComparisonInsights;
}

export interface PriceHistoryPoint {
  date: string;
  platform: Platform;
  price: number;
  availability: string;
}

export interface PriceHistoryResponse {
  product_id: string;
  history: PriceHistoryPoint[];
}

export interface CrawlJob {
  job_id: string;
  url: string;
  platform: Platform;
  crawl_type: CrawlType;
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

export interface CrawlPagination {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface CrawlStatusResponse {
  stats: CrawlStats;
  jobs: CrawlJob[];
  pagination: CrawlPagination;
}

export interface CrawlTriggerBody {
  url: string;
  platform: Platform;
  crawl_type?: CrawlType;
  priority?: number;
}

export interface CrawlTriggerResponse {
  job_id: string;
  status: string;
  estimated_time_seconds: number;
}

/** Live SSE price-change payload. */
export interface PriceChangeEvent {
  product_id: string;
  platform: Platform;
  old_price: number;
  new_price: number;
  timestamp: string;
}

export interface CompetitiveIntelResponse {
  lowest_price_per_category: Array<{
    category: string;
    product_id: string;
    title: string;
    platform: Platform;
    price: number;
  }>;
  biggest_price_drops_24h: Array<{
    product_id: string;
    title: string;
    platform: Platform;
    old_price: number;
    new_price: number;
    drop_pct: number;
  }>;
  out_of_stock_alerts: Array<{
    product_id: string;
    title: string;
    platform: Platform;
    last_available: string | null;
  }>;
  new_arrivals_7d: Array<{
    product_id: string;
    title: string;
    brand: string;
    best_price: number;
  }>;
}

/** Standardised API error envelope surfaced by the axios interceptor. */
export interface ApiErrorShape {
  message: string;
  code?: string;
}

/** Filters shared between the product explorer and compare suggestions. */
export interface ProductFilters {
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  availability?: Availability;
  sort?: SortOption;
}

/** Available filter facets, derived from live data (brands scoped to category). */
export interface FacetsResponse {
  categories: string[];
  brands: string[];
}
