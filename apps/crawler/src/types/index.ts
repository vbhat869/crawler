/** Shared types for the crawler service. */

export type PlatformName = string;

/** A normalised product extracted from a product detail page. */
export interface ExtractionResult {
  title: string | null;
  price: number | null;
  originalPrice: number | null;
  rating: number | null;
  ratingCount: number | null;
  availability: 'in_stock' | 'out_of_stock';
  imageUrl: string | null;
  url: string;
  platform: PlatformName;
}

/** CSS selectors used to locate fields on a site's pages. */
export interface SiteSelectors {
  productList: string;
  productLink: string;
  title: string;
  price: string;
  originalPrice: string;
  rating: string;
  ratingCount: string;
  availability: string;
  image: string;
  nextPage: string;
}

/** Parsers turning raw on-page text into typed values. */
export interface SiteExtraction {
  priceParser: (text: string) => number;
  ratingParser: (text: string) => number;
  countParser: (text: string) => number;
}

export interface SiteRateLimit {
  requestsPerMinute: number;
  delayBetweenPages: { min: number; max: number };
}

export interface SitePagination {
  type: 'click' | 'url_param' | 'scroll';
  maxPages: number;
}

/**
 * Per-site configuration: defines WHAT to extract and WHERE to find it.
 * Whether a field lives on the listing page or the detail page is captured by
 * `detailScrape` — some crawl-friendly sites expose everything on the listing
 * page, so we skip per-product navigation for them.
 */
export interface SiteConfig {
  name: PlatformName;
  baseUrl: string;
  /** Build a search/listing URL for a query + 1-based page number. */
  searchUrl: (query: string, page: number) => string;
  selectors: SiteSelectors;
  extraction: SiteExtraction;
  rateLimit: SiteRateLimit;
  pagination: SitePagination;
  /**
   * When true, the crawler follows each productLink to a detail page and
   * extracts there (marketplaces). When false, every field is read directly
   * from the cards on the listing page (simpler, crawl-friendly catalogues).
   */
  detailScrape: boolean;
  /** Max products to take per listing page. */
  perPageLimit: number;
}

/** A unit of work pulled from the crawl_jobs table. */
export interface CrawlJobRow {
  job_id: string;
  url: string;
  platform: string;
  crawl_type: string;
  retry_count: number;
}
