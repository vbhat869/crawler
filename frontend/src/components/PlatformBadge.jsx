const PLATFORM_STYLES = {
  amazon: { label: 'Amazon', bg: 'bg-orange-100', text: 'text-orange-700', dot: 'bg-platform-amazon' },
  flipkart: { label: 'Flipkart', bg: 'bg-blue-100', text: 'text-blue-700', dot: 'bg-platform-flipkart' },
  myntra: { label: 'Myntra', bg: 'bg-pink-100', text: 'text-pink-700', dot: 'bg-platform-myntra' },
};

/** Small colored badge identifying an eCommerce platform. */
export default function PlatformBadge({ platform }) {
  const style = PLATFORM_STYLES[platform] || {
    label: platform,
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    dot: 'bg-slate-400',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${style.bg} ${style.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}
