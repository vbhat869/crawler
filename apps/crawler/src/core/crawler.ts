/**
 * Main crawl function. Opens a real Chromium browser, navigates listing pages,
 * extracts product data (from detail pages or listing cards depending on the
 * site), and applies the full resilience stack: rate limiting, retry, circuit
 * breaker, and DOM-drift tracking.
 */
import type { Redis } from 'ioredis';
import type { ElementHandle, Page } from 'playwright';
import type { ExtractionResult, SiteConfig } from '../types/index.js';
import { createContext } from './browser.js';
import { randomDelay } from './stealth.js';
import { detectChallenge, ChallengeError } from './challenge.js';
import { extractProductData, extractField } from './extractor.js';
import { withRetry } from '../resilience/retrier.js';
import { acquireSlot } from '../resilience/rateLimiter.js';
import { isCircuitOpen, recordOutcome } from '../resilience/circuitBreaker.js';
import { trackExtraction, checkDomDrift } from '../resilience/domDrift.js';
import { logger } from '../utils/logger.js';

const ATTR_RE = /^(.*)::attr\(([^)]+)\)$/;

/** Split a selector into its CSS part and optional attribute name. */
function parseSelector(selector: string): { css: string; attr: string | null } {
  const m = ATTR_RE.exec(selector);
  return m ? { css: m[1]!.trim(), attr: m[2]!.trim() } : { css: selector, attr: null };
}

function toAbsolute(baseUrl: string, href: string): string {
  if (href.startsWith('http')) return href;
  return baseUrl.replace(/\/$/, '') + (href.startsWith('/') ? href : `/${href}`);
}

/** Crawl up to `maxPages` listing pages for a query and return extracted products. */
export async function crawlProducts(
  config: SiteConfig,
  searchQuery: string,
  jobId: string,
  redis: Redis,
): Promise<ExtractionResult[]> {
  const results: ExtractionResult[] = [];
  const context = await createContext();
  const linkSel = parseSelector(config.selectors.productLink);

  try {
    for (let pageNum = 1; pageNum <= config.pagination.maxPages; pageNum++) {
      if (await isCircuitOpen(redis, config.name)) {
        logger.warn({ platform: config.name, jobId }, 'circuit open — stopping crawl');
        break;
      }

      await acquireSlot(redis, config.name, config.rateLimit.requestsPerMinute);
      await randomDelay(config.rateLimit.delayBetweenPages);

      const url = config.searchUrl(searchQuery, pageNum);
      const listPage = await context.newPage();

      try {
        await withRetry(
          async () => {
            const response = await listPage.goto(url, {
              waitUntil: 'domcontentloaded',
              timeout: 30000,
            });
            // Bail out before waiting on product selectors if the page is an
            // anti-bot challenge — retrying it from the same IP won't help.
            const challenge = await detectChallenge(listPage, response);
            if (challenge) throw new ChallengeError(challenge, config.name);
            await listPage.waitForSelector(config.selectors.productList, { timeout: 10000 });
          },
          {
            maxRetries: 2,
            baseDelay: 1000,
            label: `list:${config.name}:${pageNum}`,
            shouldRetry: (err) => !(err instanceof ChallengeError),
          },
        );

        if (config.detailScrape) {
          await crawlViaDetailPages(config, listPage, linkSel, jobId, redis, results);
        } else {
          await crawlViaListingCards(config, listPage, redis, results);
        }
      } catch (err) {
        await recordOutcome(redis, config.name, false);
        // A challenge means the whole site is gated right now: stop this crawl
        // and let the job loop classify it as blocked (→ DLQ, non-retryable).
        if (err instanceof ChallengeError) {
          logger.error(
            { platform: config.name, page: pageNum, jobId, challenge: err.challenge },
            'anti-bot challenge detected — aborting crawl',
          );
          throw err;
        }
        logger.error(
          { platform: config.name, page: pageNum, jobId, error: errMsg(err) },
          'listing page failed — possible block or DOM drift',
        );
      } finally {
        await listPage.close().catch(() => undefined);
      }

      const drift = await checkDomDrift(redis, config.name);
      if (drift.isDrift) {
        logger.warn({ platform: config.name, nullRate: drift.nullRate }, 'pausing — DOM drift');
        break;
      }
    }
  } finally {
    await context.close().catch(() => undefined);
  }

  logger.info({ platform: config.name, jobId, found: results.length }, 'crawl finished');
  return results;
}

/** Marketplace flow: collect product links, visit each detail page, extract. */
async function crawlViaDetailPages(
  config: SiteConfig,
  listPage: Page,
  linkSel: { css: string; attr: string | null },
  jobId: string,
  redis: Redis,
  results: ExtractionResult[],
): Promise<void> {
  const anchors = await listPage.$$(linkSel.css);
  const hrefs: string[] = [];
  for (const a of anchors) {
    const href = await a.getAttribute(linkSel.attr ?? 'href');
    if (href) hrefs.push(href);
  }

  for (const href of hrefs.slice(0, config.perPageLimit)) {
    await acquireSlot(redis, config.name, config.rateLimit.requestsPerMinute);
    await randomDelay(config.rateLimit.delayBetweenPages);

    const fullUrl = toAbsolute(config.baseUrl, href);
    const detailPage = await listPage.context().newPage();
    try {
      await detailPage.goto(fullUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
      const extracted = await extractProductData(detailPage, config);
      const ok = Boolean(extracted.title && extracted.price);
      await trackExtraction(redis, config.name, ok);
      await recordOutcome(redis, config.name, ok);
      if (ok) results.push({ ...extracted, url: fullUrl, platform: config.name });
    } catch (err) {
      await trackExtraction(redis, config.name, false);
      await recordOutcome(redis, config.name, false);
      logger.warn({ url: fullUrl, jobId, error: errMsg(err) }, 'product page extraction failed');
    } finally {
      await detailPage.close().catch(() => undefined);
    }
  }
}

/** Catalogue flow: every field lives on the listing card — no detail navigation. */
async function crawlViaListingCards(
  config: SiteConfig,
  listPage: Page,
  redis: Redis,
  results: ExtractionResult[],
): Promise<void> {
  const cards = await listPage.$$(config.selectors.productList);
  for (const card of cards.slice(0, config.perPageLimit)) {
    const extracted = await extractProductData(card as ElementHandle, config);
    const href = await extractField(card as ElementHandle, config.selectors.productLink);
    const ok = Boolean(extracted.title && extracted.price);
    await trackExtraction(redis, config.name, ok);
    await recordOutcome(redis, config.name, ok);
    if (ok) {
      results.push({
        ...extracted,
        url: href ? toAbsolute(`${config.baseUrl}/catalogue/`, href) : config.baseUrl,
        platform: config.name,
      });
    }
  }
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
