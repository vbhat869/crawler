import { describe, it, expect } from 'vitest';
import type { Page, Response } from 'playwright';
import { detectChallenge, ChallengeError, classifyError } from '../src/core/challenge.js';

/** Minimal Page stub exposing only what detectChallenge inspects. */
function makePage(opts: {
  title?: string;
  body?: string;
  selectors?: Record<string, number>;
}): Page {
  const selectors = opts.selectors ?? {};
  return {
    title: async () => opts.title ?? '',
    url: () => 'https://example.com/listing',
    locator: (sel: string) => ({
      first: () => ({ count: async () => selectors[sel] ?? 0 }),
    }),
    evaluate: async () => opts.body ?? '',
  } as unknown as Page;
}

function makeResponse(status: number): Response {
  return { status: () => status } as unknown as Response;
}

describe('detectChallenge', () => {
  it('flags HTTP 429 as rate limiting', async () => {
    expect(await detectChallenge(makePage({}), makeResponse(429))).toBe('rate_limited');
  });

  it('flags HTTP 403/503 as access denied', async () => {
    expect(await detectChallenge(makePage({}), makeResponse(403))).toBe('access_denied');
    expect(await detectChallenge(makePage({}), makeResponse(503))).toBe('access_denied');
  });

  it('detects a Cloudflare interstitial by title', async () => {
    const page = makePage({ title: 'Just a moment...' });
    expect(await detectChallenge(page, makeResponse(200))).toBe('cloudflare');
  });

  it('detects an Amazon CAPTCHA by title', async () => {
    const page = makePage({ title: 'Robot Check' });
    expect(await detectChallenge(page, makeResponse(200))).toBe('captcha');
  });

  it('detects a CAPTCHA widget by selector', async () => {
    const page = makePage({ selectors: { 'iframe[src*="recaptcha"]': 1 } });
    expect(await detectChallenge(page, makeResponse(200))).toBe('captcha');
  });

  it('detects an Amazon CAPTCHA by body text', async () => {
    const page = makePage({ body: 'Enter the characters you see below to continue' });
    expect(await detectChallenge(page, makeResponse(200))).toBe('captcha');
  });

  it('returns null for a clean content page', async () => {
    const page = makePage({ title: 'Running Shoes — Results', body: 'Nike Air Max ...' });
    expect(await detectChallenge(page, makeResponse(200))).toBeNull();
  });
});

describe('classifyError', () => {
  it('preserves the blocked reason from a ChallengeError', () => {
    expect(classifyError(new ChallengeError('captcha', 'amazon'))).toBe('blocked:captcha (amazon)');
  });

  it('classifies selector/navigation timeouts', () => {
    expect(classifyError(new Error('page.waitForSelector: Timeout 10000ms exceeded'))).toMatch(
      /^timeout/,
    );
  });

  it('classifies network errors', () => {
    expect(classifyError(new Error('net::ERR_CONNECTION_RESET'))).toBe('network error');
  });
});
