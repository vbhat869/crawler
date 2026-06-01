import { useEffect, useRef, useState } from 'react';
import SearchBar from '../components/SearchBar';
import FilterPanel from '../components/FilterPanel';
import ProductCard from '../components/ProductCard';
import { useProducts } from '../hooks/useProducts';
import { useDebounce } from '../hooks/useDebounce';
import type { ProductFilters } from '../types/api';

const INITIAL_FILTERS: ProductFilters = { sort: 'newest' };

/** Loading skeleton grid. */
function SkeletonGrid() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="skeleton h-40 w-full" />
          <div className="space-y-2 p-4">
            <div className="skeleton h-3 w-1/3" />
            <div className="skeleton h-4 w-3/4" />
            <div className="skeleton h-5 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ProductExplorer() {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<ProductFilters>(INITIAL_FILTERS);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Single debounced source of truth: only the settled value drives the query,
  // so continuous typing produces one request once you stop.
  const debouncedSearch = useDebounce(search.trim(), 300);
  const query: ProductFilters = { ...filters, q: debouncedSearch || undefined };
  const {
    data, isLoading, isError, error, fetchNextPage, hasNextPage, isFetchingNextPage,
  } = useProducts(query);

  const products = data?.pages.flatMap((p) => p.data) || [];
  const total = data?.pages[0]?.pagination?.total ?? 0;

  // Infinite scroll: fetch the next page when the sentinel enters the viewport.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]!.isIntersecting && hasNextPage && !isFetchingNextPage) {
        fetchNextPage();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const patch = (p: Partial<ProductFilters>) => setFilters((prev) => ({ ...prev, ...p }));

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Product Explorer</h1>
          <p className="text-sm text-slate-500">
            {isLoading ? 'Loading…' : `${total} products across all platforms`}
          </p>
        </div>
        <SearchBar value={search} onChange={setSearch} />
      </header>

      <div className="flex gap-6">
        <FilterPanel
          filters={filters}
          onChange={patch}
          onReset={() => { setFilters(INITIAL_FILTERS); setSearch(''); }}
        />

        <section className="flex-1">
          {isLoading ? (
            <SkeletonGrid />
          ) : isError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
              Failed to load products: {error.message}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No products match your filters.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((product) => (
                  <ProductCard key={product.product_id} product={product} />
                ))}
              </div>
              <div ref={sentinelRef} className="h-10" />
              {isFetchingNextPage && (
                <p className="py-4 text-center text-sm text-slate-400">Loading more…</p>
              )}
              {!hasNextPage && products.length > 0 && (
                <p className="py-4 text-center text-xs text-slate-400">End of results</p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
