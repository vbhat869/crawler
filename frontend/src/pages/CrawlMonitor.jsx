import { useState } from 'react';
import { CheckCircle2, Clock, TimerReset, AlertTriangle, Play } from 'lucide-react';
import { useCrawlStatus, useTriggerCrawl } from '../hooks/useCrawlStatus.js';
import StatusBadge from '../components/StatusBadge.jsx';
import PlatformBadge from '../components/PlatformBadge.jsx';

const PLATFORMS = ['amazon', 'flipkart', 'myntra'];
const STATUSES = ['pending', 'running', 'complete', 'failed'];

function StatCard({ icon: Icon, label, value, tone }) {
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

export default function CrawlMonitor() {
  const [filters, setFilters] = useState({});
  const { data, isLoading } = useCrawlStatus(filters);
  const trigger = useTriggerCrawl();
  const [form, setForm] = useState({ url: '', platform: 'amazon' });
  const [toast, setToast] = useState(null);

  const stats = data?.stats;
  const jobs = data?.jobs || [];

  const submit = (e) => {
    e.preventDefault();
    if (!form.url) return;
    trigger.mutate(form, {
      onSuccess: (res) => {
        setToast({ type: 'success', msg: `Job ${res.job_id.slice(0, 8)}… queued (~${res.estimated_time_seconds}s)` });
        setForm({ url: '', platform: 'amazon' });
        setTimeout(() => setToast(null), 4000);
      },
      onError: (err) => {
        setToast({ type: 'error', msg: err.message });
        setTimeout(() => setToast(null), 4000);
      },
    });
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Crawl Monitor</h1>
        <p className="text-sm text-slate-500">Auto-refreshes every 30 seconds.</p>
      </header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Clock} label="Total Jobs" value={stats?.total ?? '—'} tone="bg-brand-light text-brand" />
        <StatCard icon={CheckCircle2} label="Success Rate" value={stats ? `${stats.success_rate}%` : '—'} tone="bg-emerald-100 text-emerald-600" />
        <StatCard icon={TimerReset} label="Avg Duration" value={stats ? `${stats.avg_duration_seconds}s` : '—'} tone="bg-accent-light text-accent" />
        <StatCard icon={AlertTriangle} label="DLQ Count" value={stats?.dlq_count ?? '—'} tone="bg-red-100 text-red-600" />
      </div>

      {/* Trigger form */}
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex-1 min-w-[240px]">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Recrawl URL</label>
          <input
            value={form.url}
            onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
            placeholder="https://www.amazon.in/product/…"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Platform</label>
          <select
            value={form.platform}
            onChange={(e) => setForm((f) => ({ ...f, platform: e.target.value }))}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm capitalize outline-none focus:border-brand"
          >
            {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <button
          type="submit"
          disabled={trigger.isPending}
          className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
        >
          <Play size={16} /> Trigger
        </button>
      </form>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <select
          value={filters.platform || ''}
          onChange={(e) => setFilters((f) => ({ ...f, platform: e.target.value || undefined }))}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm capitalize"
        >
          <option value="">All platforms</option>
          {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select
          value={filters.status || ''}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value || undefined }))}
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
                <tr key={j.job_id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50">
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

      {toast && (
        <div
          className={`fixed bottom-6 right-6 rounded-lg px-4 py-3 text-sm font-medium text-white shadow-lg ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-red-600'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
