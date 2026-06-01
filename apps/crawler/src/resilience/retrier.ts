/** Exponential backoff with jitter: 1s → 2s → 4s → 8s → 16s (max 5 retries). */
import { logger } from '../utils/logger.js';

export interface RetryOptions {
  maxRetries?: number;
  baseDelay?: number;
  label?: string;
  /** Return false to stop retrying immediately (e.g. anti-bot challenges). */
  shouldRetry?: (err: unknown) => boolean;
}

/**
 * Run `fn`, retrying on failure with exponential backoff + jitter.
 * Delay for attempt n = baseDelay * 2^n * (0.8..1.2). Throws the last error
 * if all retries are exhausted or `shouldRetry` returns false.
 */
export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const { maxRetries = 5, baseDelay = 1000, label = 'op', shouldRetry } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (shouldRetry && !shouldRetry(err)) throw err;
      if (attempt === maxRetries) break;
      const jitter = 0.8 + Math.random() * 0.4;
      const delay = baseDelay * Math.pow(2, attempt) * jitter;
      logger.warn(
        { label, attempt: attempt + 1, delayMs: Math.round(delay) },
        'retrying after failure',
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
