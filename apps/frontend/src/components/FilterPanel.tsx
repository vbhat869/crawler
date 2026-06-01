import { useFacets } from '../hooks/useProducts';
import { formatINR } from '../utils/format';
import type { ProductFilters, SortOption } from '../types/api';

const SORTS: { value: SortOption; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: Low → High' },
  { value: 'price_desc', label: 'Price: High → Low' },
  { value: 'rating', label: 'Rating' },
];
const MAX_PRICE = 80000;

interface FilterPanelProps {
  filters: ProductFilters;
  onChange: (patch: Partial<ProductFilters>) => void;
  onReset: () => void;
}

/** Left sidebar filter panel. */
export default function FilterPanel({ filters, onChange, onReset }: FilterPanelProps) {
  // Facets are data-driven: categories are the full distinct set; brands are
  // scoped to the selected category so we never show an irrelevant brand.
  const { data: facets } = useFacets(filters.category);
  const categories = facets?.categories ?? [];
  const brands = facets?.brands ?? [];

  // Changing category resets the brand: the brand chips are scoped to the
  // category, so a previously-picked brand may no longer apply (and combining
  // them could silently return zero results).
  const onCategoryChange = (category: string | undefined) => {
    onChange({ category, brand: undefined });
  };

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
          onChange={(e) => onCategoryChange(e.target.value || undefined)}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Brand
        </label>
        <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
          {brands.length === 0 ? (
            <span className="text-xs text-slate-400">
              {filters.category ? `No brands in ${filters.category}.` : 'No brands available.'}
            </span>
          ) : (
            brands.map((b) => {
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
            })
          )}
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
          onChange={(e) => onChange({ sort: e.target.value as SortOption })}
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
