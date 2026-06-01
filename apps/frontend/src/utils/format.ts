import type { Product } from '../types/api';
import footwearImg from '../assets/categories/footwear.svg';
import electronicsImg from '../assets/categories/electronics.svg';
import clothingImg from '../assets/categories/clothing.svg';
import beautyImg from '../assets/categories/beauty.svg';
import genericImg from '../assets/categories/generic.svg';

const CATEGORY_IMAGES: Record<string, string> = {
  Footwear: footwearImg,
  Electronics: electronicsImg,
  Clothing: clothingImg,
  Beauty: beautyImg,
};

/** Local, offline category artwork for a product (mapped by top-level category). */
export function categoryImage(category?: string): string {
  return (category && CATEGORY_IMAGES[category]) || genericImg;
}

/** Format a number as Indian Rupees. */
export function formatINR(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value));
}

/** Lowest price across a product's platform entries. */
export function bestPrice(product: Product | null | undefined): number | null {
  const prices = (product?.platforms || [])
    .map((p) => Number(p.price?.current))
    .filter((n) => Number.isFinite(n));
  return prices.length ? Math.min(...prices) : null;
}

/** Highest rating across a product's platform entries. */
export function bestRating(product: Product | null | undefined): number | null {
  const ratings = (product?.platforms || [])
    .map((p) => Number(p.rating?.score))
    .filter((n) => Number.isFinite(n));
  return ratings.length ? Math.max(...ratings) : null;
}

/** True if any platform reports the product in stock. */
export function isInStock(product: Product | null | undefined): boolean {
  return (product?.platforms || []).some((p) => p.availability === 'in_stock');
}

/** Stable color for a brand initial avatar. */
export function brandColor(brand = ''): string {
  const palette = ['#0D9488', '#00A6ED', '#7C3AED', '#DB2777', '#EA580C', '#0891B2', '#65A30D'];
  let hash = 0;
  for (let i = 0; i < brand.length; i += 1) hash = brand.charCodeAt(i) + ((hash << 5) - hash);
  return palette[Math.abs(hash) % palette.length]!;
}

/**
 * A self-contained product placeholder rendered as an inline SVG data URI.
 * Works with zero network access (no external CDN), so it always displays.
 */
export function placeholderImage(brand = '', label = ''): string {
  const color = brandColor(brand);
  const initial = (brand || '?').charAt(0).toUpperCase();
  const caption = (label || brand || '').slice(0, 22);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${color}"/>
        <stop offset="100%" stop-color="${color}" stop-opacity="0.75"/>
      </linearGradient>
    </defs>
    <rect width="400" height="400" fill="url(#g)"/>
    <text x="200" y="190" font-family="system-ui,Segoe UI,sans-serif" font-size="150" font-weight="700" fill="#ffffff" fill-opacity="0.95" text-anchor="middle" dominant-baseline="central">${initial}</text>
    <text x="200" y="300" font-family="system-ui,Segoe UI,sans-serif" font-size="26" fill="#ffffff" fill-opacity="0.85" text-anchor="middle">${caption}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
