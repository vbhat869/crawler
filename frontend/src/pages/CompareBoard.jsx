import { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { Plus } from 'lucide-react';
import { useCompare } from '../hooks/useCompare.js';
import { useProducts } from '../hooks/useProducts.js';
import ComparisonTable from '../components/ComparisonTable.jsx';
import { getCompareIds, addCompareId, removeCompareId } from '../utils/compareStore.js';
import { formatINR } from '../utils/format.js';

const PLATFORM_COLORS = { amazon: '#FF9900', flipkart: '#2874F0', myntra: '#FF3F6C' };
const MAX = 5;

/** Pivot compared products into per-product bars keyed by platform price. */
function buildChartData(products) {
  const platforms = new Set();
  const rows = products.map((p) => {
    const row = { name: p.title.length > 20 ? `${p.title.slice(0, 20)}…` : p.title };
    (p.platforms || []).forEach((pl) => {
      platforms.add(pl.platform);
      row[pl.platform] = Number(pl.price);
    });
    return row;
  });
  return { rows, platforms: [...platforms] };
}

export default function CompareBoard() {
  const [ids, setIds] = useState(getCompareIds());
  const [search, setSearch] = useState('');

  useEffect(() => {
    const handler = () => setIds(getCompareIds());
    window.addEventListener('compare-change', handler);
    return () => window.removeEventListener('compare-change', handler);
  }, []);

  const { data, isLoading } = useCompare(ids);
  const { data: suggestions } = useProducts(search ? { q: search } : {});
  const suggestionList = (suggestions?.pages?.[0]?.data || []).slice(0, 6);

  const products = data?.products || [];
  const { rows, platforms } = buildChartData(products);

  const add = (id) => { setIds(addCompareId(id)); setSearch(''); };
  const remove = (id) => setIds(removeCompareId(id));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Comparison Board</h1>
        <p className="text-sm text-slate-500">Compare up to {MAX} products side by side.</p>
      </header>

      {/* Add product search */}
      <div className="relative max-w-md">
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm">
          <Plus size={16} className="text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name to add a product…"
            disabled={ids.length >= MAX}
            className="w-full text-sm outline-none disabled:bg-transparent"
          />
        </div>
        {search && suggestionList.length > 0 && (
          <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
            {suggestionList.map((p) => (
              <li key={p.product_id}>
                <button
                  onClick={() => add(p.product_id)}
                  disabled={ids.includes(p.product_id)}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50 disabled:opacity-40"
                >
                  <span className="truncate">{p.title}</span>
                  <span className="ml-2 shrink-0 text-xs text-slate-400">{p.brand}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {ids.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          Add products above (or use the “Compare” button on a product page) to begin.
        </div>
      ) : isLoading ? (
        <div className="skeleton h-64 w-full rounded-xl" />
      ) : (
        <>
          <ComparisonTable products={products} onRemove={remove} />

          {data?.comparison && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <SummaryCard
                label="Lowest price"
                value={data.comparison.lowest_price ? formatINR(data.comparison.lowest_price.price) : '—'}
                sub={data.comparison.lowest_price?.platform}
              />
              <SummaryCard
                label="Highest rated"
                value={data.comparison.highest_rated ? `★ ${data.comparison.highest_rated.score.toFixed(1)}` : '—'}
              />
              <SummaryCard
                label="Common platforms"
                value={data.comparison.common_platforms?.join(', ') || 'None'}
              />
            </div>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
              Price by Platform
            </h2>
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={rows} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 11, fill: '#94a3b8' }} width={48} />
                <Tooltip formatter={(v, n) => [formatINR(v), n]} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Legend />
                {platforms.map((p) => (
                  <Bar key={p} dataKey={p} name={p} fill={PLATFORM_COLORS[p] || '#64748b'} radius={[4, 4, 0, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </section>
        </>
      )}
    </div>
  );
}

function SummaryCard({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-1 text-xl font-bold text-slate-900">{value}</div>
      {sub && <div className="text-xs capitalize text-slate-500">{sub}</div>}
    </div>
  );
}
