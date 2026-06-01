/** Pagination helpers. url_param sites build URLs directly; click/scroll handled here. */
import type { Page } from 'playwright';
import type { SiteConfig } from '../types/index.js';

/**
 * Advance to the next page for click/scroll pagination types. Returns true if a
 * next page was reached. For `url_param` sites the caller builds URLs directly
 * via `config.searchUrl`, so this is a no-op returning false.
 */
export async function goToNextPage(page: Page, config: SiteConfig): Promise<boolean> {
  switch (config.pagination.type) {
    case 'click': {
      const next = await page.$(config.selectors.nextPage);
      if (!next) return false;
      await Promise.all([
        page.waitForLoadState('domcontentloaded').catch(() => undefined),
        next.click().catch(() => undefined),
      ]);
      return true;
    }
    case 'scroll': {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(1500);
      return true;
    }
    case 'url_param':
    default:
      return false;
  }
}
