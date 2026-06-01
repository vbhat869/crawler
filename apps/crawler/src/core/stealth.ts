/** Anti-detection helpers: masking automation signals + human-like delays. */
import type { BrowserContext } from 'playwright';

/**
 * Inject a script (before any page script runs) that hides the most common
 * automation tells: navigator.webdriver, missing plugins, empty languages.
 */
export async function applyStealth(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    Object.defineProperty(navigator, 'languages', { get: () => ['en-IN', 'en'] });
    Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
    // Chrome runtime stub
    (window as unknown as { chrome?: unknown }).chrome = { runtime: {} };
  });
}

/** Sleep for a random duration within [min, max] ms (politeness jitter). */
export async function randomDelay(range: { min: number; max: number }): Promise<void> {
  const ms = range.min + Math.random() * (range.max - range.min);
  await new Promise((resolve) => setTimeout(resolve, ms));
}
