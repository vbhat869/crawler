/** Platform identity + brand colours, shared across UI and validation. */
import type { PlatformName } from '../types/product.js';

export const PLATFORMS: readonly PlatformName[] = ['amazon', 'flipkart', 'books'] as const;

export interface PlatformMeta {
  label: string;
  /** Tailwind-friendly accent colour token. */
  color: string;
  hex: string;
}

export const PLATFORM_META: Record<PlatformName, PlatformMeta> = {
  amazon: { label: 'Amazon', color: 'orange-500', hex: '#f97316' },
  flipkart: { label: 'Flipkart', color: 'blue-500', hex: '#3b82f6' },
  books: { label: 'Books', color: 'teal-500', hex: '#14b8a6' },
};
