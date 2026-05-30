/** Format a number as Indian Rupees. */
export function formatINR(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value));
}

/** Lowest price across a product's platform entries. */
export function bestPrice(product) {
  const prices = (product?.platforms || [])
    .map((p) => Number(p.price))
    .filter((n) => Number.isFinite(n));
  return prices.length ? Math.min(...prices) : null;
}

/** Highest rating across a product's platform entries. */
export function bestRating(product) {
  const ratings = (product?.platforms || [])
    .map((p) => Number(p.rating))
    .filter((n) => Number.isFinite(n));
  return ratings.length ? Math.max(...ratings) : null;
}

/** True if any platform reports the product in stock. */
export function isInStock(product) {
  return (product?.platforms || []).some((p) => p.availability === 'in_stock');
}

/** Stable color for a brand initial avatar. */
export function brandColor(brand = '') {
  const palette = ['#1B4FD8', '#0D7377', '#7C3AED', '#DB2777', '#EA580C', '#0891B2', '#65A30D'];
  let hash = 0;
  for (let i = 0; i < brand.length; i += 1) hash = brand.charCodeAt(i) + ((hash << 5) - hash);
  return palette[Math.abs(hash) % palette.length];
}
