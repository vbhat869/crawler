import { useState, useEffect, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, TimerReset, AlertTriangle, Play, X, ExternalLink, Search, ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import { useCrawlStatus, useTriggerCrawl, type CrawlStatusFilters } from '../hooks/useCrawlStatus';
import { useCrawlStream } from '../hooks/useCrawlStream';
import { useDebounce } from '../hooks/useDebounce';
import StatusBadge from '../components/StatusBadge';
import PlatformBadge from '../components/PlatformBadge';
import { formatINR } from '../utils/format';
import type { CrawlJob, Platform } from '../types/api';

const PLATFORMS: Platform[] = ['amazon', 'flipkart', 'books'];
const STATUSES = ['pending', 'running', 'complete', 'failed', 'dlq'];

/**
 * Build a real listing/search URL from a free-text keyword for the chosen
 * platform. The user crawls *anything* (no fixed preset list) — we just know
 * each marketplace's search-URL shape. `books.toscrape.com` is a no-search
 * scraping sandbox, so it always crawls the full catalogue.
 */
function buildSearchUrl(platform: Platform, query: string): string {
  const q = query.trim();
  switch (platform) {
    case 'amazon':
      return `https://www.amazon.in/s?k=${encodeURIComponent(q)}`;
    case 'flipkart':
      return `https://www.flipkart.com/search?q=${encodeURIComponent(q)}`;
    case 'books':
      return 'https://books.toscrape.com/catalogue/page-1.html';
  }
}

const PAGE_SIZE = 10;

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  tone: string;
}

function StatCard({ icon: Icon, label, value, tone }: StatCardProps) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${tone}`}>
        <Icon size={20} />
      </div>
      <div>
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</div>
        <div className="text-xl font-bold text-slate-900">{value}</div>
      </div>
    </div>
  );
}

interface Toast {
  type: 'success' | 'error';
  msg: string;
}

export default function CrawlMonitor() {
  const queryClient = useQueryClient();

  // Trigger form: a keyword + platform builds the real URL (still editable).
  const [platform, setPlatform] = useState<Platform>('books');
  const [query, setQuery] = useState<string>('');
  const [url, setUrl] = useState<string>(buildSearchUrl('books', ''));
  const [urlEdited, setUrlEdited] = useState(false);

  // Table controls: platform/status filters, debounced search, pagination.
  const [tablePlatform, setTablePlatform] = useState<string>('');
  const [tableStatus, setTableStatus] = useState<string>('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [page, setPage] = useState(1);

  const filters: CrawlStatusFilters = {
    platform: tablePlatform || undefined,
    status: tableStatus || undefined,
    q: debouncedSearch || undefined,
    page,
    limit: PAGE_SIZE,
  };
  const { data, isLoading } = useCrawlStatus(filters);
  const trigger = useTriggerCrawl();
  const [toast, setToast] = useState<Toast | null>(null);
  const [selectedJob, setSelectedJob] = useState<CrawlJob | null>(null);

  // Reset to page 1 whenever a filter/search narrows the result set.
  useEffect(() => {
    setPage(1);
  }, [tablePlatform, tableStatus, debouncedSearch]);

  // Push-based updates: refetch status whenever the backend reports a change.
  useCrawlStream(() => {
    queryClient.invalidateQueries({ queryKey: ['crawl-status'] });
  });

  const stats = data?.stats;
  const jobs = data?.jobs || [];
  const pagination = data?.pagination;

  // Keep the URL in sync with keyword + platform until the user hand-edits it.
  const onQueryChange = (next: string) => {
    setQuery(next);
    if (!urlEdited) setUrl(buildSearchUrl(platform, next));
  };
  const onPlatformChange = (next: Platform) => {
    setPlatform(next);
    if (!urlEdited) setUrl(buildSearchUrl(next, query));
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const target = url.trim();
    if (!target) {
      setToast({ type: 'error', msg: 'Enter a URL to crawl first.' });
      setTimeout(() => setToast(null), 4000);
      return;
    }
    trigger.mutate(
      { url: target, platform },
      {
        onSuccess: (res) => {
          setToast({
            type: 'success',
            msg: `Job ${res.job_id.slice(0, 8)}… queued — Playwright crawling ${platform} (~${res.estimated_time_seconds}s)`,
          });
          setTimeout(() => setToast(null), 4000);
        },
        onError: (err) => {
          setToast({ type: 'error', msg: err.message });
          setTimeout(() => setToast(null), 4000);
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Crawl Monitor</h1>
        <p className="text-sm text-slate-500">
          Real <span className="font-medium text-brand">Playwright</span> crawls against live sites — each job launches a
          headless browser, navigates listing/detail pages, extracts products, and ingests them into the catalog. Live
          updates via SSE; click a row for details.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Clock} label="Total Jobs" value={stats?.total ?? '—'} tone="bg-brand-light text-brand" />
        <StatCard icon={CheckCircle2} label="Success Rate" value={stats ? `${stats.success_rate}%` : '—'} tone="bg-emerald-100 text-emerald-600" />
        <StatCard icon={TimerReset} label="Avg Duration" value={stats ? `${stats.avg_duration_seconds}s` : '—'} tone="bg-accent-light text-accent" />
        <StatCard icon={AlertTriangle} label="DLQ Count" value={stats?.dlq_count ?? '—'} tone="bg-red-100 text-red-600" />
      </div>

      {/* Trigger form */}
      <form onSubmit={submit} className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-slate-800">Trigger a crawl</h2>
          <p className="text-xs text-slate-500">
            Give a <span className="font-medium">listing / search / category URL</span> — one job paginates the
            listing and ingests <span className="font-medium">many products</span>. You never trigger per product.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Platform</label>
            <select
              value={platform}
              onChange={(e) => onPlatformChange(e.target.value as Platform)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm capitalize outline-none focus:border-brand"
            >
              {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="flex-1 min-w-[220px]">
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">
              What to crawl
            </label>
            <input
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              disabled={platform === 'books'}
              placeholder={platform === 'books' ? 'Full catalogue (no keyword needed)' : 'e.g. nike shoes, wireless earbuds, tshirts…'}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand disabled:bg-slate-50 disabled:text-slate-400"
            />
          </div>
          <button
            type="submit"
            disabled={trigger.isPending}
            className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
          >
            <Play size={16} /> Trigger
          </button>
        </div>
        {/* Resolved URL (editable for full custom URLs / direct paste). */}
        <div className="mt-3">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">
            Crawl URL <span className="font-normal normal-case text-slate-400">— auto-built, editable</span>
          </label>
          <div className="flex items-center gap-2">
            <input
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setUrlEdited(true);
              }}
              placeholder="https://www.amazon.in/s?k=…"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs outline-none focus:border-brand"
            />
            {urlEdited && (
              <button
                type="button"
                onClick={() => {
                  setUrlEdited(false);
                  setUrl(buildSearchUrl(platform, query));
                }}
                className="shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-500 hover:border-brand hover:text-brand"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Filters + search */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search jobs by URL or job id…"
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm outline-none focus:border-brand"
          />
        </div>
        <select
          value={tablePlatform}
          onChange={(e) => setTablePlatform(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm capitalize"
        >
          <option value="">All platforms</option>
          {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select
          value={tableStatus}
          onChange={(e) => setTableStatus(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm capitalize"
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Job table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
              <th className="p-3">Job ID</th>
              <th className="p-3">Platform</th>
              <th className="p-3">Type</th>
              <th className="p-3">Priority</th>
              <th className="p-3">Status</th>
              <th className="p-3">Duration</th>
              <th className="p-3">Created</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={7} className="p-6 text-center text-slate-400">Loading…</td></tr>
            ) : jobs.length === 0 ? (
              <tr><td colSpan={7} className="p-6 text-center text-slate-400">No jobs found.</td></tr>
            ) : (
              jobs.map((j) => (
                <tr
                  key={j.job_id}
                  onClick={() => setSelectedJob(j)}
                  className="cursor-pointer border-b border-slate-50 last:border-0 hover:bg-slate-50"
                >
                  <td className="p-3 font-mono text-xs text-slate-500">{j.job_id.slice(0, 8)}…</td>
                  <td className="p-3"><PlatformBadge platform={j.platform} /></td>
                  <td className="p-3 capitalize text-slate-600">{j.crawl_type}</td>
                  <td className="p-3 text-slate-600">P{j.priority}</td>
                  <td className="p-3"><StatusBadge status={j.status} /></td>
                  <td className="p-3 text-slate-600">{j.duration_seconds != null ? `${j.duration_seconds}s` : '—'}</td>
                  <td className="p-3 text-xs text-slate-400">{new Date(j.created_at).toLocaleString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {pagination && pagination.total > 0 && (
        <div className="flex items-center justify-between text-sm text-slate-500">
          <span>
            Showing{' '}
            <span className="font-medium text-slate-700">
              {(pagination.page - 1) * pagination.limit + 1}–
              {Math.min(pagination.page * pagination.limit, pagination.total)}
            </span>{' '}
            of <span className="font-medium text-slate-700">{pagination.total}</span> jobs
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={pagination.page <= 1}
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-600 hover:border-brand disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={15} /> Prev
            </button>
            <span className="px-1 text-xs">
              Page {pagination.page} / {pagination.total_pages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
              disabled={pagination.page >= pagination.total_pages}
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-600 hover:border-brand disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-6 right-6 rounded-lg px-4 py-3 text-sm font-medium text-white shadow-lg ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-red-600'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {selectedJob && <JobDetailDrawer job={selectedJob} onClose={() => setSelectedJob(null)} />}
    </div>
  );
}

interface JobDetailDrawerProps {
  job: CrawlJob;
  onClose: () => void;
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-2.5 last:border-0">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</span>
      <span className="text-right text-sm text-slate-700">{children}</span>
    </div>
  );
}

/** Slide-over panel showing a single crawl job and the result it produced. */
function JobDetailDrawer({ job, onClose }: JobDetailDrawerProps) {
  const delta =
    job.result_old_price != null && job.result_new_price != null
      ? job.result_new_price - job.result_old_price
      : null;

  return (
    <div className="fixed inset-0 z-30 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-md flex-col overflow-y-auto bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">Crawl Job</h2>
            <p className="font-mono text-xs text-slate-400">{job.job_id}</p>
          </div>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X size={18} />
          </button>
        </header>

        <div className="px-5 py-3">
          <DetailRow label="Status"><StatusBadge status={job.status} /></DetailRow>
          <DetailRow label="Platform"><PlatformBadge platform={job.platform} /></DetailRow>
          <DetailRow label="Type"><span className="capitalize">{job.crawl_type}</span></DetailRow>
          <DetailRow label="Priority">P{job.priority}</DetailRow>
          <DetailRow label="URL">
            <span className="break-all text-xs text-slate-500">{job.url}</span>
          </DetailRow>
          <DetailRow label="Retries">{job.retry_count}</DetailRow>
          <DetailRow label="Duration">
            {job.duration_seconds != null ? `${job.duration_seconds}s` : '—'}
          </DetailRow>
          <DetailRow label="Created">{new Date(job.created_at).toLocaleString()}</DetailRow>
          {job.started_at && <DetailRow label="Started">{new Date(job.started_at).toLocaleString()}</DetailRow>}
          {job.completed_at && <DetailRow label="Completed">{new Date(job.completed_at).toLocaleString()}</DetailRow>}
          {job.error_message && (
            <DetailRow label="Error"><span className="text-red-600">{job.error_message}</span></DetailRow>
          )}
        </div>

        <div className="mx-5 mb-5 mt-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Crawl Result</h3>
          {job.result_product_id ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-slate-500">Updated product</span>
                <Link
                  to={`/products/${job.result_product_id}`}
                  className="flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
                >
                  {job.result_product_id} <ExternalLink size={13} />
                </Link>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-slate-500">Price</span>
                <span className="text-sm">
                  <span className="text-slate-400 line-through">{formatINR(job.result_old_price)}</span>
                  {' → '}
                  <span className="font-semibold text-slate-800">{formatINR(job.result_new_price)}</span>
                  {delta != null && delta !== 0 && (
                    <span className={`ml-2 font-semibold ${delta < 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                      {delta < 0 ? '▼' : '▲'} {formatINR(Math.abs(delta))}
                    </span>
                  )}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-400">
              {job.status === 'complete'
                ? 'No price change recorded (availability-only crawl).'
                : 'No result yet — job has not completed.'}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
