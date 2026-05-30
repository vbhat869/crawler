import { useCallback, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Star, GitCompareArrows, ArrowLeft } from 'lucide-react';
import { useProduct } from '../hooks/useProducts.js';
import { usePriceHistory } from '../hooks/usePriceHistory.js';
import { usePriceStream } from '../hooks/usePriceStream.js';
import PlatformBadge from '../components/PlatformBadge.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import PriceChart from '../components/PriceChart.jsx';
import LivePriceIndicator from '../components/LivePriceIndicator.jsx';
import { formatINR } from '../utils/format.js';
import { addCompareId } from '../utils/compareStore.js';

function discountPct(price, original) {
  if (!original || original <= price) return null;
  return Math.round(((original - price) / original) * 100);
}

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error } = useProduct(id);
  const { data: historyData } = usePriceHistory(id);
  const [livePlatform, setLivePlatform] = useState(null);

  const product = data?.data;

  // Live SSE updates: when one targets this product, patch the cached price and
  // flash the live indicator on the affected platform card.
  const onPriceChange = useCallback(
    (update) => {
      if (!product || update.product_id !== product.product_id) return;
      queryClient.setQueryData(['product', id], (old) => {
        if (!old?.data) return old;
        const platforms = old.data.platforms.map((p) =>
          p.platform === update.platform ? { ...p, price: update.new_price } : p,
        );
        return { ...old, data: { ...old.data, platforms } };
      });
      setLivePlatform(update.platform);
      setTimeout(() => setLivePlatform(null), 2200);
    },
    [product, id, queryClient],
  );
  usePriceStream(onPriceChange);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-6 w-1/3" />
        <div className="skeleton h-40 w-full" />
        <div className="skeleton h-64 w-full" />
      </div>
    );
  }
  if (isError) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error.message}
        <div className="mt-3">
          <Link to="/products" className="font-medium text-brand hover:underline">← Back to products</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <button onClick={() => navigate(-1)} className="flex items-center gap-1 text-sm text-slate-500 hover:text-brand">
        <ArrowLeft size={16} /> Back
      </button>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-1 text-xs text-slate-400">
            <span>{product.category?.l1}</span>
            {product.category?.l2 && (<><ChevronRight size={12} /><span>{product.category.l2}</span></>)}
            {product.category?.l3 && (<><ChevronRight size={12} /><span>{product.category.l3}</span></>)}
          </div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{product.title}</h1>
          <div className="mt-1 flex items-center gap-3">
            <span className="text-sm font-semibold text-slate-500">{product.brand}</span>
            <StatusBadge status={product.enrichment_status} />
          </div>
        </div>
        <button
          onClick={() => { addCompareId(product.product_id); navigate('/compare'); }}
          className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-dark"
        >
          <GitCompareArrows size={16} /> Compare
        </button>
      </header>

      {/* Platform price cards */}
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Platform Prices</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(product.platforms || []).map((p) => {
            const disc = discountPct(p.price, p.original_price);
            return (
              <div key={p.platform} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <PlatformBadge platform={p.platform} />
                  <LivePriceIndicator active={livePlatform === p.platform} />
                </div>
                <div className="mt-3 flex items-end gap-2">
                  <span className="text-2xl font-bold text-slate-900">{formatINR(p.price)}</span>
                  {p.original_price && p.original_price > p.price && (
                    <span className="text-sm text-slate-400 line-through">{formatINR(p.original_price)}</span>
                  )}
                  {disc && <span className="text-sm font-semibold text-emerald-600">{disc}% off</span>}
                </div>
                <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
                  {p.rating && (
                    <span className="flex items-center gap-1">
                      <Star size={12} className="fill-amber-400 text-amber-400" />
                      {Number(p.rating).toFixed(1)} ({p.review_count})
                    </span>
                  )}
                  <span className={p.availability === 'in_stock' ? 'text-emerald-600' : 'text-red-500'}>
                    {p.availability === 'in_stock' ? 'In stock' : 'Out of stock'}
                  </span>
                </div>
                {p.last_crawled_at && (
                  <p className="mt-2 text-[11px] text-slate-400">
                    Crawled {new Date(p.last_crawled_at).toLocaleString()}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Attributes */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Attributes</h2>
          <table className="w-full text-sm">
            <tbody>
              {[
                ['Color', (product.attributes?.color || []).join(', ')],
                ['Material', product.attributes?.material],
                ['Gender', product.attributes?.gender],
                ['Size type', product.attributes?.size_type],
              ].map(([k, v]) => (
                <tr key={k} className="border-b border-slate-100 last:border-0">
                  <td className="py-2 text-slate-400">{k}</td>
                  <td className="py-2 text-right font-medium text-slate-700">{v || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Price history chart */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
            Price History (90 days)
          </h2>
          <PriceChart history={historyData?.history || []} />
        </section>
      </div>

      {/* Variants */}
      {product.variants?.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Variants</h2>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((v, i) => (
              <span
                key={i}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  v.in_stock ? 'border-slate-200 text-slate-700' : 'border-slate-100 text-slate-300 line-through'
                }`}
              >
                {v.size} · {v.color}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
