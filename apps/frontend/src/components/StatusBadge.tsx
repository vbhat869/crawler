interface StatusStyle {
  label: string;
  cls: string;
}

const STATUS_STYLES: Record<string, StatusStyle> = {
  pending: { label: 'Pending', cls: 'bg-amber-100 text-amber-700' },
  running: { label: 'Running', cls: 'bg-blue-100 text-blue-700 animate-pulse' },
  complete: { label: 'Complete', cls: 'bg-emerald-100 text-emerald-700' },
  failed: { label: 'Failed', cls: 'bg-red-100 text-red-700' },
  // Enrichment statuses reuse the same component.
  partial: { label: 'Partial', cls: 'bg-amber-100 text-amber-700' },
};

/** Colored pill for a crawl/enrichment status. */
export default function StatusBadge({ status }: { status: string }) {
  const style: StatusStyle = STATUS_STYLES[status] || { label: status, cls: 'bg-slate-100 text-slate-600' };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${style.cls}`}>
      {style.label}
    </span>
  );
}
