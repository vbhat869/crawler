import { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { Plus, X } from 'lucide-react';
import { useCompare } from '../hooks/useCompare';
import { useProducts } from '../hooks/useProducts';
import { useDebounce } from '../hooks/useDebounce';
import ComparisonTable from '../components/ComparisonTable';
import { getCompareIds, addCompareId, removeCompareId } from '../utils/compareStore';
import { formatINR } from '../utils/format';
import type { Product } from '../types/api';

const PLATFORM_COLORS: Record<string, string> = { amazon: '#FF9900', flipkart: '#2874F0', books: '#14b8a6' };
const MAX = 5;

type ChartRow = { name: string } & Record<string, string | number>;

interface ChartData {
  rows: ChartRow[];
  platforms: string[];
}

/** Pivot compared products into per-product bars keyed by platform price. */
function buildChartData(products: Product[]): ChartData {
  const platforms = new Set<string>();
  const rows: ChartRow[] = products.map((p) => {
    const row: ChartRow = { name: p.title.length > 20 ? `${p.title.slice(0, 20)}…` : p.title };
    (p.platforms || []).forEach((pl) => {
      platforms.add(pl.name);
      row[pl.name] = Number(pl.price?.current);
    });
    return row;
  });
  return { rows, platforms: [...platforms] };
}

export default function CompareBoard() {
  const [ids, setIds] = useState<string[]>(getCompareIds());
  const [search, setSearch] = useState('');

  useEffect(() => {
    const handler = () => setIds(getCompareIds());
    window.addEventListener('compare-change', handler);
    return () => window.removeEventListener('compare-change', handler);
  }, []);

  const debouncedSearch = useDebounce(search.trim(), 300);
  const { data, isLoading } = useCompare(ids);
  const { data: suggestions } = useProducts(debouncedSearch ? { q: debouncedSearch } : {});
  const suggestionList = (suggestions?.pages?.[0]?.data || []).slice(0, 6);

  const products = data?.products || [];
  const { rows, platforms } = buildChartData(products);

  const add = (id: string) => { setIds(addCompareId(id)); setSearch(''); };
  const remove = (id: string) => setIds(removeCompareId(id));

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
      ) : products.length < 2 ? (
        // A side-by-side comparison is meaningless with one product, so we keep
        // the heavy table/chart/cards hidden until there's something to compare.
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-600">
            Add at least one more product to start comparing.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            The comparison table and charts appear once you’ve selected two or more products.
          </p>
          {products.length > 0 && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {products.map((p) => (
                <span
                  key={p.product_id}
                  className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-sm text-slate-700"
                >
                  {p.title.length > 28 ? `${p.title.slice(0, 28)}…` : p.title}
                  <button
                    onClick={() => remove(p.product_id)}
                    className="text-slate-400 hover:text-red-500"
                    title="Remove"
                  >
                    <X size={14} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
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
                <YAxis tickFormatter={(v: number) => `₹${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 11, fill: '#94a3b8' }} width={48} />
                <Tooltip
                  formatter={(v, n) => [formatINR(Number(v)), n]}
                  contentStyle={{ borderRadius: 8, fontSize: 12 }}
                  cursor={{ fill: 'rgba(13, 148, 136, 0.08)' }}
                />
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

interface SummaryCardProps {
  label: string;
  value: string;
  sub?: string;
}

function SummaryCard({ label, value, sub }: SummaryCardProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-1 text-xl font-bold text-slate-900">{value}</div>
      {sub && <div className="text-xs capitalize text-slate-500">{sub}</div>}
    </div>
  );
}
