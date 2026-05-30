import { formatINR } from '../utils/format.js';

const CATEGORIES = ['Footwear', 'Electronics', 'Clothing', 'Beauty'];
const BRANDS = [
  'Nike', 'Adidas', 'Puma', 'Samsung', 'Apple', 'OnePlus',
  "Levi's", 'H&M', 'Zara', "L'Oreal", 'Maybelline', 'Lakme',
];
const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: Low → High' },
  { value: 'price_desc', label: 'Price: High → Low' },
  { value: 'rating', label: 'Rating' },
];
const MAX_PRICE = 80000;

/**
 * Left sidebar filter panel.
 * @param {{ filters: object, onChange: (patch: object) => void, onReset: () => void }} props
 */
export default function FilterPanel({ filters, onChange, onReset }) {
  return (
    <aside className="w-64 shrink-0 space-y-6 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-700">Filters</h2>
        <button onClick={onReset} className="text-xs font-medium text-brand hover:underline">
          Reset
        </button>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Category
        </label>
        <select
          value={filters.category || ''}
          onChange={(e) => onChange({ category: e.target.value || undefined })}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        >
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Brand
        </label>
        <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
          {BRANDS.map((b) => {
            const active = filters.brand === b;
            return (
              <button
                key={b}
                onClick={() => onChange({ brand: active ? undefined : b })}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'border-brand bg-brand text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-brand'
                }`}
              >
                {b}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Max price · {formatINR(filters.maxPrice || MAX_PRICE)}
        </label>
        <input
          type="range"
          min="0"
          max={MAX_PRICE}
          step="500"
          value={filters.maxPrice || MAX_PRICE}
          onChange={(e) => onChange({ maxPrice: Number(e.target.value) || undefined })}
          className="w-full accent-brand"
        />
      </div>

      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          In stock only
        </label>
        <button
          onClick={() =>
            onChange({ availability: filters.availability === 'in_stock' ? undefined : 'in_stock' })
          }
          className={`relative h-5 w-9 rounded-full transition ${
            filters.availability === 'in_stock' ? 'bg-brand' : 'bg-slate-300'
          }`}
        >
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${
              filters.availability === 'in_stock' ? 'left-4.5 translate-x-0.5' : 'left-0.5'
            }`}
          />
        </button>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Sort by
        </label>
        <select
          value={filters.sort || 'newest'}
          onChange={(e) => onChange({ sort: e.target.value })}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        >
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </div>
    </aside>
  );
}
