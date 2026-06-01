/** Core catalog domain types shared by backend + frontend. */

export type PlatformName = 'amazon' | 'flipkart' | 'books';
export type Availability = 'in_stock' | 'out_of_stock' | 'limited';
export type EnrichmentStatus = 'pending' | 'processing' | 'complete' | 'partial' | 'failed';

/** A single platform listing embedded in a product's `platforms` array. */
export interface PlatformEntry {
  name: PlatformName;
  external_id: string;
  url: string;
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

export interface ProductCategory {
  l1: string;
  l2: string;
  l3: string;
}

export interface ProductAttributes {
  color: string[];
  material: string;
  gender: 'Men' | 'Women' | 'Unisex' | 'Kids';
  size_type: string;
  [key: string]: unknown;
}

export interface ProductVariant {
  sku: string;
  size: string;
  size_us?: string;
  color: string;
  price_delta: number;
}

export interface Product {
  id: number;
  product_id: string;
  title: string;
  brand: string;
  category: ProductCategory;
  attributes: ProductAttributes;
  platforms: PlatformEntry[];
  variants: ProductVariant[];
  images: string[];
  enrichment_status: EnrichmentStatus;
  confidence_scores: Record<string, number>;
  created_at: string;
  updated_at: string;
}

export interface PriceHistoryEntry {
  date: string;
  platform: string;
  price: number;
  original_price: number | null;
  availability: string;
}

export interface ComparisonResult {
  products: Product[];
  comparison: {
    lowest_price: { product_id: string; platform: string; price: number } | null;
    highest_rated: { product_id: string; platform: string; score: number } | null;
    best_availability: string[];
    common_platforms: string[];
    price_range: { min: number; max: number };
  };
}

export interface CompetitiveIntel {
  lowest_price_per_category: Array<{
    category: string;
    product_id: string;
    title: string;
    price: number;
    platform: string;
  }>;
  biggest_price_drops_24h: Array<{
    product_id: string;
    title: string;
    old_price: number;
    new_price: number;
    drop_pct: number;
    platform: string;
  }>;
  out_of_stock_alerts: Array<{
    product_id: string;
    title: string;
    platform: string;
    last_available: string;
  }>;
  new_arrivals_7d: Product[];
}

export interface PriceChangeEvent {
  product_id: string;
  platform: string;
  old_price: number;
  new_price: number;
  change_pct: number;
  timestamp: string;
}
