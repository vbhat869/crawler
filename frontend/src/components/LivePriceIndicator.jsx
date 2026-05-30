import { Radio } from 'lucide-react';

/**
 * Pulse indicator shown when a live SSE price update arrives for a product.
 * @param {{ active: boolean }} props
 */
export default function LivePriceIndicator({ active }) {
  if (!active) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-600 animate-pulsePrice">
      <Radio size={12} className="animate-pulse" />
      Live
    </span>
  );
}
