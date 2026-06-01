import { Search } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}

/**
 * Controlled search input. Intentionally NOT debounced itself — the parent
 * owns the raw value and debounces it (see useDebounce) so there's a single,
 * clear source of truth and no firing on mount.
 */
export default function SearchBar({ value, onChange, placeholder = 'Search products…' }: SearchBarProps) {
  return (
    <div className="relative w-full max-w-xl">
      <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm shadow-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
      />
    </div>
  );
}
