/**
 * books.toscrape.com — a sandbox catalogue explicitly built for scraping.
 *
 * This is a GUARANTEED-crawlable real target: real Playwright navigation, real
 * HTML, real pagination — but no anti-bot defences. It ensures the crawl demo
 * always produces real products end-to-end, even when marketplace targets block.
 *
 * Everything we need lives on the listing cards, so `detailScrape` is false
 * (no per-product navigation needed). Prices are native GBP.
 */
import type { SiteConfig } from '../../types/index.js';

const STAR_WORDS: Record<string, number> = {
  One: 1,
  Two: 2,
  Three: 3,
  Four: 4,
  Five: 5,
};

export const booksConfig: SiteConfig = {
  name: 'books',
  baseUrl: 'https://books.toscrape.com',
  searchUrl: (_query, page) => `https://books.toscrape.com/catalogue/page-${page}.html`,
  selectors: {
    productList: 'article.product_pod',
    productLink: 'h3 a::attr(href)',
    title: 'h3 a::attr(title)',
    price: '.price_color',
    originalPrice: '.price_color',
    rating: 'p.star-rating::attr(class)',
    ratingCount: '.no-such-review-count',
    availability: '.instock.availability',
    image: '.image_container img::attr(src)',
    nextPage: 'li.next a::attr(href)',
  },
  extraction: {
    // "£51.77" -> 51.77
    priceParser: (text) => parseFloat(text.replace(/[^0-9.]/g, '')),
    // "star-rating Three" -> 3
    ratingParser: (text) => {
      const word = text.replace('star-rating', '').trim();
      return STAR_WORDS[word] ?? 0;
    },
    countParser: (text) => parseInt(text.replace(/[^0-9]/g, ''), 10),
  },
  rateLimit: { requestsPerMinute: 30, delayBetweenPages: { min: 500, max: 1200 } },
  pagination: { type: 'url_param', maxPages: 3 },
  detailScrape: false,
  perPageLimit: 10,
};
