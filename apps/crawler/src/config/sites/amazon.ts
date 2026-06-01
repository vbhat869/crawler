/**
 * Amazon.in site configuration.
 *
 * NOTE: These are real, current-as-of-authoring selectors. Marketplaces change
 * markup frequently and actively defend against bots — a live crawl may hit
 * CAPTCHAs / 429s, which the resilience layer (retry, circuit breaker, DOM-drift)
 * is built to detect and handle. The selectors below demonstrate the production
 * extraction design.
 */
import type { SiteConfig } from '../../types/index.js';

export const amazonConfig: SiteConfig = {
  name: 'amazon',
  baseUrl: 'https://www.amazon.in',
  searchUrl: (query, page) =>
    `https://www.amazon.in/s?k=${encodeURIComponent(query)}&page=${page}`,
  selectors: {
    productList: '[data-component-type="s-search-result"]',
    productLink: 'h2 a.a-link-normal::attr(href)',
    title: '#productTitle',
    price: '.a-price-whole',
    originalPrice: '.a-price[data-a-strike] .a-offscreen',
    rating: '.a-icon-alt',
    ratingCount: '#acrCustomerReviewText',
    availability: '#availability span',
    image: '#landingImage::attr(src)',
    nextPage: '.s-pagination-next',
  },
  extraction: {
    priceParser: (text) => parseInt(text.replace(/[₹,.\s]/g, ''), 10),
    ratingParser: (text) => parseFloat(text.split(' ')[0] ?? '0'),
    countParser: (text) => parseInt(text.replace(/[^0-9]/g, ''), 10),
  },
  rateLimit: { requestsPerMinute: 10, delayBetweenPages: { min: 2000, max: 5000 } },
  pagination: { type: 'url_param', maxPages: 3 },
  detailScrape: true,
  perPageLimit: 8,
};
