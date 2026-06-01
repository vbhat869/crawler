/** Site registry: maps a platform name to its crawl configuration. */
import type { SiteConfig } from '../../types/index.js';
import { amazonConfig } from './amazon.js';
import { flipkartConfig } from './flipkart.js';
import { booksConfig } from './books.js';

const REGISTRY: Record<string, SiteConfig> = {
  amazon: amazonConfig,
  flipkart: flipkartConfig,
  books: booksConfig,
};

/** Look up a site config by platform name. Throws if unknown. */
export function getSiteConfig(platform: string): SiteConfig {
  const config = REGISTRY[platform.toLowerCase()];
  if (!config) {
    throw new Error(`No crawler config registered for platform "${platform}"`);
  }
  return config;
}

/** Names of all configured platforms. */
export function supportedPlatforms(): string[] {
  return Object.keys(REGISTRY);
}

/**
 * Derive a search query from a job URL. For marketplaces we read the q/k param;
 * for sandbox catalogues the query is irrelevant. Falls back to "shoes".
 */
export function extractSearchQuery(url: string): string {
  try {
    const parsed = new URL(url);
    const q =
      parsed.searchParams.get('k') ??
      parsed.searchParams.get('q') ??
      parsed.searchParams.get('search_query');
    return q && q.trim().length > 0 ? q.trim() : 'shoes';
  } catch {
    return 'shoes';
  }
}
