import { useQuery } from '@tanstack/react-query';
import { get } from '../api/client.js';

/**
 * Price history for a product over a date range.
 * @param {string} id
 * @param {{ platform?: string, granularity?: 'daily'|'weekly' }} [opts]
 */
export function usePriceHistory(id, opts = {}) {
  return useQuery({
    queryKey: ['price-history', id, opts],
    queryFn: () => {
      const params = new URLSearchParams();
      if (opts.platform) params.set('platform', opts.platform);
      if (opts.granularity) params.set('granularity', opts.granularity);
      return get(`/products/${id}/price-history?${params.toString()}`);
    },
    enabled: Boolean(id),
  });
}
