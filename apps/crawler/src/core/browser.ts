/**
 * Playwright browser pool. Launches one Chromium (via playwright-extra so the
 * puppeteer stealth plugin can mask automation fingerprints) and hands out fresh
 * contexts, each with a rotated User-Agent and — when configured — its own proxy.
 */
import { chromium as playwrightChromium, type Browser, type BrowserContext } from 'playwright';
import { addExtra } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { env } from '../config/env.js';
import { getRandomUserAgent } from '../utils/userAgent.js';
import { hasProxies, nextProxy, proxyLabel } from '../utils/proxy.js';
import { applyStealth } from './stealth.js';
import { logger } from '../utils/logger.js';

let browser: Browser | null = null;
let launcher: typeof playwrightChromium | null = null;

/**
 * Build the launcher once. We wrap OUR pinned playwright chromium with
 * addExtra (not playwright-extra's default chromium, which can resolve a
 * different playwright-core whose bundled browser revision won't match the
 * Docker image). The stealth plugin then patches ~15 headless fingerprint tells.
 */
function getLauncher(): typeof playwrightChromium {
  if (launcher) return launcher;
  if (!env.stealth) {
    launcher = playwrightChromium;
    return launcher;
  }
  try {
    const extra = addExtra(playwrightChromium);
    extra.use(StealthPlugin());
    launcher = extra as unknown as typeof playwrightChromium;
    logger.info('stealth plugin enabled');
  } catch (err) {
    logger.warn({ error: String(err) }, 'stealth plugin failed to load — continuing without it');
    launcher = playwrightChromium;
  }
  return launcher;
}

/** Lazily launch (or reuse) the shared Chromium instance. */
export async function getBrowser(): Promise<Browser> {
  if (browser && browser.isConnected()) return browser;
  browser = (await getLauncher().launch({
    headless: env.headless,
    args: [
      '--no-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--disable-dev-shm-usage',
    ],
    // Enable per-context proxies (set on newContext) when a pool is configured.
    ...(hasProxies() ? { proxy: { server: 'per-context' } } : {}),
  })) as unknown as Browser;
  return browser;
}

/** Create a fresh, realistic browser context (rotated UA + proxy, IN locale, stealth). */
export async function createContext(): Promise<BrowserContext> {
  const b = await getBrowser();
  const proxy = nextProxy();
  const context = await b.newContext({
    userAgent: getRandomUserAgent(),
    viewport: { width: 1366, height: 768 },
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    extraHTTPHeaders: {
      'Accept-Language': 'en-IN,en;q=0.9',
    },
    ...(proxy ? { proxy } : {}),
  });
  if (proxy) logger.debug({ proxy: proxyLabel(proxy) }, 'context using proxy');
  await applyStealth(context);
  return context;
}

/** Close the shared browser (call on shutdown). */
export async function closeBrowser(): Promise<void> {
  if (browser) {
    await browser.close();
    browser = null;
  }
}
