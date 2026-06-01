import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { Boxes, GitCompareArrows, Radar, Activity, Layers } from 'lucide-react';

const NAV = [
  { to: '/products', label: 'Product Explorer', icon: Boxes },
  { to: '/compare', label: 'Comparison Board', icon: GitCompareArrows },
  { to: '/intel', label: 'Competitive Intel', icon: Radar },
  { to: '/crawl', label: 'Crawl Monitor', icon: Activity },
];

/** App shell with a dark sidebar and a content area. */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col self-start bg-sidebar text-slate-200">
        <div className="flex items-center gap-2 px-6 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand">
            <Layers size={20} className="text-white" />
          </div>
          <div>
            <div className="text-sm font-bold leading-tight text-white">Rubick</div>
            <div className="text-[11px] text-slate-400">Catalog Intelligence</div>
          </div>
        </div>
        <nav className="mt-2 flex-1 space-y-1 px-3">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive ? 'bg-brand text-white' : 'text-slate-300 hover:bg-sidebar-hover'
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 px-6 py-4 text-[11px] text-slate-500">
          Multi-Platform Engine · v1.0
        </div>
      </aside>
      <main className="flex-1 overflow-x-hidden">
        <div className="mx-auto max-w-7xl px-8 py-6">{children}</div>
      </main>
    </div>
  );
}
