/**
 * Anti-bot challenge detection.
 *
 * Major retailers gate suspicious traffic behind CAPTCHAs and JS challenges
 * (Amazon "Robot Check", Cloudflare "Just a moment…", PerimeterX/HUMAN access
 * denials). Retrying these from the same IP/fingerprint is pointless and only
 * burns the retry budget — so when we detect one we raise a ChallengeError,
 * which the job loop treats as NON-retryable and sends straight to the DLQ with
 * a classified reason. The real fix is rotating residential proxies and/or a
 * CAPTCHA-solving / managed-unblock provider (see proxy.ts + README).
 */
import type { Page, Response } from 'playwright';

export type ChallengeType =
  | 'captcha'
  | 'cloudflare'
  | 'access_denied'
  | 'rate_limited';

/** Thrown when a page is an anti-bot challenge rather than real content. */
export class ChallengeError extends Error {
  readonly challenge: ChallengeType;
  constructor(challenge: ChallengeType, detail?: string) {
    super(`blocked:${challenge}${detail ? ` (${detail})` : ''}`);
    this.name = 'ChallengeError';
    this.challenge = challenge;
  }
}

const TITLE_MARKERS: Array<{ type: ChallengeType; re: RegExp }> = [
  { type: 'cloudflare', re: /just a moment|checking your browser|attention required/i },
  { type: 'captcha', re: /robot check|are you a human|captcha|verify you are human/i },
  { type: 'access_denied', re: /access denied|access to this page has been denied|sorry!?/i },
];

const BODY_MARKERS: Array<{ type: ChallengeType; re: RegExp }> = [
  { type: 'captcha', re: /enter the characters you see below|type the characters you see in this image/i },
  { type: 'access_denied', re: /access to this page has been denied|to discuss automated access/i },
  { type: 'rate_limited', re: /too many requests|request rate|unusual traffic/i },
];

const CHALLENGE_SELECTORS: Array<{ type: ChallengeType; selector: string }> = [
  { type: 'captcha', selector: 'iframe[src*="recaptcha"]' },
  { type: 'captcha', selector: 'iframe[src*="hcaptcha"]' },
  { type: 'captcha', selector: 'form[action*="validateCaptcha"]' },
  { type: 'captcha', selector: '#captchacharacters' },
  { type: 'access_denied', selector: '#px-captcha' },
  { type: 'cloudflare', selector: '#cf-challenge-running, .cf-browser-verification' },
];

/**
 * Inspect a freshly-loaded page (and optional navigation response) for anti-bot
 * challenges. Returns the challenge type, or null if the page looks like real
 * content. Fast and fail-safe — any inspection error is treated as "no challenge".
 */
export async function detectChallenge(
  page: Page,
  response?: Response | null,
): Promise<ChallengeType | null> {
  try {
    // 1. HTTP status: 403/429/503 from these origins almost always means blocked.
    const status = response?.status();
    if (status === 429) return 'rate_limited';
    if (status === 403 || status === 503) return 'access_denied';

    // 2. Title markers (cheap, no DOM query).
    const title = (await page.title().catch(() => '')) || '';
    for (const { type, re } of TITLE_MARKERS) {
      if (re.test(title)) return type;
    }

    // 3. Known challenge widgets.
    for (const { type, selector } of CHALLENGE_SELECTORS) {
      if (await page.locator(selector).first().count().then((n) => n > 0).catch(() => false)) {
        return type;
      }
    }

    // 4. Body-text markers (only the first slice, to stay cheap).
    const text = (await page.evaluate(() => document.body?.innerText?.slice(0, 4000) ?? '').catch(
      () => '',
    )) as string;
    for (const { type, re } of BODY_MARKERS) {
      if (re.test(text)) return type;
    }

    return null;
  } catch {
    return null;
  }
}

/** Classify any crawl error into a short, stable reason for the DLQ/error column. */
export function classifyError(err: unknown): string {
  if (err instanceof ChallengeError) return err.message; // already "blocked:<type>"
  const msg = err instanceof Error ? err.message : String(err);
  if (/timeout|waitforselector|exceeded/i.test(msg)) return 'timeout: selector/navigation';
  if (/net::|econnrefused|enotfound|socket hang up|tunnel/i.test(msg)) return 'network error';
  if (/proxy/i.test(msg)) return 'proxy error';
  return msg.slice(0, 200);
}
