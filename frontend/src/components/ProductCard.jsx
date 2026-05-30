import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import PlatformBadge from './PlatformBadge.jsx';
import { formatINR, bestPrice, bestRating, isInStock, brandColor } from '../utils/format.js';

/** Find the platform offering the lowest price. */
function cheapestPlatform(product) {
  let best = null;
  for (const p of product.platforms || []) {
    if (best === null || Number(p.price) < Number(best.price)) best = p;
  }
  return best;
}

/** Product grid card linking to the detail page. */
export default function ProductCard({ product }) {
  const price = bestPrice(product);
  const rating = bestRating(product);
  const inStock = isInStock(product);
  const cheapest = cheapestPlatform(product);
  const initial = (product.brand || '?').charAt(0).toUpperCase();

  return (
    <Link
      to={`/products/${product.product_id}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div
        className="flex h-40 items-center justify-center text-5xl font-bold text-white/90"
        style={{ backgroundColor: brandColor(product.brand) }}
      >
        {initial}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {product.brand}
          </span>
          {cheapest && <PlatformBadge platform={cheapest.platform} />}
        </div>
        <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-medium text-slate-800 group-hover:text-brand">
          {product.title}
        </h3>
        <div className="mt-auto flex items-end justify-between pt-2">
          <div>
            <div className="text-lg font-bold text-slate-900">{formatINR(price)}</div>
            {rating !== null && (
              <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                <Star size={13} className="fill-amber-400 text-amber-400" />
                {rating.toFixed(1)}
              </div>
            )}
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              inStock ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
            }`}
          >
            {inStock ? 'In stock' : 'Out of stock'}
          </span>
        </div>
      </div>
    </Link>
  );
}
