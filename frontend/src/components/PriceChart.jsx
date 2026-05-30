import { useMemo, useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { formatINR } from '../utils/format.js';

const PLATFORM_COLORS = {
  amazon: '#FF9900',
  flipkart: '#2874F0',
  myntra: '#FF3F6C',
};

/** Pivot a flat history list into per-date rows keyed by platform. */
function pivot(history) {
  const byDate = new Map();
  const platforms = new Set();
  for (const row of history) {
    platforms.add(row.platform);
    if (!byDate.has(row.date)) byDate.set(row.date, { date: row.date });
    byDate.get(row.date)[row.platform] = row.price;
  }
  return {
    data: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
    platforms: [...platforms],
  };
}

/**
 * Recharts price-history line chart, one line per platform, with toggles.
 * @param {{ history: Array<{date,platform,price}> }} props
 */
export default function PriceChart({ history = [] }) {
  const { data, platforms } = useMemo(() => pivot(history), [history]);
  const [hidden, setHidden] = useState(() => new Set());

  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-400">
        No price history available.
      </div>
    );
  }

  const toggle = (platform) =>
    setHidden((prev) => {
      const next = new Set(prev);
      next.has(platform) ? next.delete(platform) : next.add(platform);
      return next;
    });

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        {platforms.map((p) => (
          <button
            key={p}
            onClick={() => toggle(p)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium capitalize transition ${
              hidden.has(p) ? 'border-slate-200 text-slate-400' : 'border-slate-300 text-slate-700'
            }`}
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PLATFORM_COLORS[p] }} />
            {p}
          </button>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={data} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis
            dataKey="date"
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            minTickGap={40}
          />
          <YAxis
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
            width={48}
          />
          <Tooltip
            formatter={(value, name) => [formatINR(value), name]}
            labelStyle={{ fontWeight: 600 }}
            contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
          />
          <Legend />
          {platforms
            .filter((p) => !hidden.has(p))
            .map((p) => (
              <Line
                key={p}
                type="monotone"
                dataKey={p}
                name={p}
                stroke={PLATFORM_COLORS[p] || '#64748b'}
                strokeWidth={2}
                dot={false}
                connectNulls
              />
            ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
