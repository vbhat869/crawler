/** Typed environment configuration for the crawler service. */

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const env = {
  databaseUrl: required(
    'DATABASE_URL',
    'postgresql://rubick:rubick123@localhost:5432/rubick_catalog',
  ),
  redisUrl: required('REDIS_URL', 'redis://localhost:6379'),
  backendUrl: required('BACKEND_URL', 'http://localhost:3001'),
  /** Run Chromium headless (always true in Docker). */
  headless: (process.env.HEADLESS ?? 'true') !== 'false',
  /** How often to poll for pending jobs when idle (ms). */
  pollIntervalMs: Number(process.env.POLL_INTERVAL_MS ?? 10000),
  /**
   * Optional proxy pool. Accepts a comma-separated list in PROXY_URLS
   * (e.g. http://user:pass@host1:port,http://user:pass@host2:port) and/or a
   * single PROXY_URL. Each browser context picks one (rotated) so traffic is
   * spread across many IPs — the single biggest lever against IP-based blocks.
   */
  proxyUrls: parseProxyList(),
  /** Apply the puppeteer-extra stealth plugin (fingerprint masking). */
  stealth: (process.env.STEALTH ?? 'true') !== 'false',
  logLevel: process.env.LOG_LEVEL ?? 'info',
} as const;

/** Merge PROXY_URLS (comma-separated) and PROXY_URL into a deduped pool. */
function parseProxyList(): string[] {
  const raw = [
    ...(process.env.PROXY_URLS?.split(',') ?? []),
    ...(process.env.PROXY_URL ? [process.env.PROXY_URL] : []),
  ];
  return [...new Set(raw.map((s) => s.trim()).filter((s) => s.length > 0))];
}
