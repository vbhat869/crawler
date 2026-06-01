import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import PlatformBadge from './PlatformBadge';
import { formatINR, bestPrice, bestRating, isInStock } from '../utils/format';
import type { Product } from '../types/api';

const GREEN = 'bg-emerald-50 text-emerald-800 font-semibold';

interface ComparisonRow {
  label: string;
  render: (p: Product) => ReactNode;
  highlight?: (p: Product) => boolean;
}

interface ComparisonTableProps {
  products: Product[];
  onRemove: (id: string) => void;
}

/** Side-by-side comparison table with best-value highlighting. */
export default function ComparisonTable({ products, onRemove }: ComparisonTableProps) {
  const prices = products.map(bestPrice);
  const ratings = products.map(bestRating);
  const minPrice = Math.min(...prices.filter((n): n is number => n !== null));
  const maxRating = Math.max(...ratings.filter((n): n is number => n !== null));

  const rows: ComparisonRow[] = [
    { label: 'Brand', render: (p) => p.brand },
    {
      label: 'Best Price',
      render: (p) => formatINR(bestPrice(p)),
      highlight: (p) => bestPrice(p) === minPrice,
    },
    {
      label: 'Rating',
      render: (p) => {
        const r = bestRating(p);
        return r !== null ? `★ ${r.toFixed(1)}` : '—';
      },
      highlight: (p) => bestRating(p) === maxRating,
    },
    {
      label: 'Availability',
      render: (p) => (isInStock(p) ? 'In stock' : 'Out of stock'),
      highlight: (p) => isInStock(p),
    },
    {
      label: 'Platforms',
      render: (p) => (
        <div className="flex flex-wrap gap-1">
          {(p.platforms || []).map((pl) => (
            <PlatformBadge key={pl.name} platform={pl.name} />
          ))}
        </div>
      ),
    },
    { label: 'Category', render: (p) => p.category?.l1 || '—' },
    { label: 'Color', render: (p) => (p.attributes?.color || []).join(', ') || '—' },
    { label: 'Material', render: (p) => p.attributes?.material || '—' },
  ];

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-slate-50 p-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
              Attribute
            </th>
            {products.map((p) => (
              <th key={p.product_id} className="min-w-[180px] border-l border-slate-100 p-3 text-left align-top">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={`/products/${p.product_id}`}
                    className="font-medium text-slate-800 hover:text-brand hover:underline"
                  >
                    {p.title}
                  </Link>
                  <button
                    onClick={() => onRemove(p.product_id)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-red-500"
                    title="Remove"
                  >
                    <X size={14} />
                  </button>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-slate-100">
              <td className="sticky left-0 z-10 bg-slate-50 p-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
                {row.label}
              </td>
              {products.map((p) => (
                <td
                  key={p.product_id}
                  className={`border-l border-slate-100 p-3 align-top text-slate-700 ${
                    row.highlight && row.highlight(p) ? GREEN : ''
                  }`}
                >
                  {row.render(p)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
