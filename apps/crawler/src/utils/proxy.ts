/** Optional proxy pool with round-robin rotation per browser context. */
import { env } from '../config/env.js';

export interface ProxyOption {
  server: string;
  username?: string;
  password?: string;
}

let cursor = 0;

/** Parse a single proxy URL (http://user:pass@host:port) into Playwright shape. */
function parse(url: string): ProxyOption | null {
  try {
    const u = new URL(url);
    const opt: ProxyOption = { server: `${u.protocol}//${u.host}` };
    if (u.username) opt.username = decodeURIComponent(u.username);
    if (u.password) opt.password = decodeURIComponent(u.password);
    return opt;
  } catch {
    return null;
  }
}

/** True when at least one proxy is configured. */
export function hasProxies(): boolean {
  return env.proxyUrls.length > 0;
}

/**
 * Return the next proxy in the pool (round-robin), or undefined for a direct
 * connection when none are configured. Rotating per context spreads requests
 * across IPs so no single address accumulates a blockable request rate.
 */
export function nextProxy(): ProxyOption | undefined {
  if (env.proxyUrls.length === 0) return undefined;
  const url = env.proxyUrls[cursor % env.proxyUrls.length]!;
  cursor += 1;
  return parse(url) ?? undefined;
}

/** Host:port of a proxy for logging (never logs credentials). */
export function proxyLabel(proxy: ProxyOption | undefined): string {
  return proxy ? proxy.server : 'direct';
}
