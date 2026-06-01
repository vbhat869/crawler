import type { ReactNode } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { TrendingDown, Tag, PackageX, Sparkles, type LucideIcon } from 'lucide-react';
import { get } from '../api/client';
import PlatformBadge from '../components/PlatformBadge';
import { formatINR } from '../utils/format';
import type { CompetitiveIntelResponse } from '../types/api';

function useCompetitiveIntel(): UseQueryResult<CompetitiveIntelResponse, Error> {
  return useQuery({
    queryKey: ['competitive-intel'],
    queryFn: () => get<CompetitiveIntelResponse>('/competitive-intel'),
    staleTime: 60_000,
  });
}

interface PanelProps {
  icon: LucideIcon;
  title: string;
  tone: string;
  children: ReactNode;
}

function Panel({ icon: Icon, title, tone, children }: PanelProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <header className="flex items-center gap-2 border-b border-slate-100 px-5 py-3">
        <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}>
          <Icon size={16} />
        </div>
        <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
      </header>
      <div className="p-2">{children}</div>
    </section>
  );
}

interface ProductRowProps {
  id?: string;
  title: string;
  right: ReactNode;
  sub?: ReactNode;
}

function ProductRow({ id, title, right, sub }: ProductRowProps) {
  const inner = (
    <div className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-slate-50">
      <div className="min-w-0">
        <div className="truncate text-sm font-medium text-slate-700">{title}</div>
        {sub && <div className="text-xs text-slate-400">{sub}</div>}
      </div>
      <div className="ml-3 shrink-0 text-right">{right}</div>
    </div>
  );
  return id ? <Link to={`/products/${id}`}>{inner}</Link> : inner;
}

export default function CompetitiveIntel() {
  const { data, isLoading, isError, error } = useCompetitiveIntel();

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-64 rounded-xl" />)}
      </div>
    );
  }
  if (isError || !data) {
    return <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">{error?.message || 'Failed to load.'}</div>;
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Competitive Intelligence</h1>
        <p className="text-sm text-slate-500">Cross-platform pricing and availability signals.</p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel icon={Tag} title="Lowest Price per Category" tone="bg-brand-light text-brand">
          {(data.lowest_price_per_category || []).map((row) => (
            <ProductRow
              key={row.category}
              id={row.product_id}
              title={row.title}
              sub={row.category}
              right={
                <div className="flex flex-col items-end">
                  <span className="font-bold text-slate-900">{formatINR(row.price)}</span>
                  <PlatformBadge platform={row.platform} />
                </div>
              }
            />
          ))}
        </Panel>

        <Panel icon={TrendingDown} title="Biggest Price Drops (24h)" tone="bg-emerald-100 text-emerald-600">
          {(data.biggest_price_drops_24h || []).length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-slate-400">No drops in the last 24h.</p>
          ) : (
            data.biggest_price_drops_24h.map((row, i) => (
              <ProductRow
                key={`${row.product_id}-${i}`}
                id={row.product_id}
                title={row.title}
                sub={<span><PlatformBadge platform={row.platform} /></span>}
                right={
                  <div className="flex flex-col items-end">
                    <span className="font-bold text-emerald-600">-{row.drop_pct}%</span>
                    <span className="text-xs text-slate-400">
                      <span className="line-through">{formatINR(row.old_price)}</span> → {formatINR(row.new_price)}
                    </span>
                  </div>
                }
              />
            ))
          )}
        </Panel>

        <Panel icon={PackageX} title="Out of Stock Alerts" tone="bg-red-100 text-red-600">
          {(data.out_of_stock_alerts || []).length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-slate-400">Everything is in stock.</p>
          ) : (
            data.out_of_stock_alerts.map((row, i) => (
              <ProductRow
                key={`${row.product_id}-${i}`}
                id={row.product_id}
                title={row.title}
                sub={`Last available ${row.last_available || 'unknown'}`}
                right={<PlatformBadge platform={row.platform} />}
              />
            ))
          )}
        </Panel>

        <Panel icon={Sparkles} title="New Arrivals (7 days)" tone="bg-accent-light text-accent">
          {(data.new_arrivals_7d || []).length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-slate-400">No new arrivals this week.</p>
          ) : (
            data.new_arrivals_7d.map((row) => (
              <ProductRow
                key={row.product_id}
                id={row.product_id}
                title={row.title}
                sub={row.brand}
                right={<span className="font-bold text-slate-900">{formatINR(row.best_price)}</span>}
              />
            ))
          )}
        </Panel>
      </div>
    </div>
  );
}
