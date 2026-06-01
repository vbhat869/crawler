/**
 * Flipkart site configuration.
 *
 * Same caveat as Amazon: live markup shifts and anti-bot defences apply.
 * Selectors reflect Flipkart's listing/detail structure at time of authoring.
 */
import type { SiteConfig } from '../../types/index.js';

export const flipkartConfig: SiteConfig = {
  name: 'flipkart',
  baseUrl: 'https://www.flipkart.com',
  searchUrl: (query, page) =>
    `https://www.flipkart.com/search?q=${encodeURIComponent(query)}&page=${page}`,
  selectors: {
    productList: '._1AtVbE',
    productLink: 'a._1fQZEK, a.s1Q9rs::attr(href)',
    title: 'span.B_NuCI, h1._9E25nV',
    price: 'div._30jeq3',
    originalPrice: 'div._3I9_wc',
    rating: 'div._3LWZlK',
    ratingCount: 'span._2_R_DZ span',
    availability: 'div._16FRp0',
    image: 'img._396cs4, img._2r_T1I::attr(src)',
    nextPage: 'a._1LKTO3 span:last-child',
  },
  extraction: {
    priceParser: (text) => parseInt(text.replace(/[₹,]/g, ''), 10),
    ratingParser: (text) => parseFloat(text.trim()),
    countParser: (text) => parseInt(text.replace(/[^0-9]/g, ''), 10),
  },
  rateLimit: { requestsPerMinute: 8, delayBetweenPages: { min: 3000, max: 7000 } },
  pagination: { type: 'url_param', maxPages: 3 },
  detailScrape: true,
  perPageLimit: 8,
};
