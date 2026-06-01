import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { get } from '../api/client';
import type { Platform, PriceHistoryResponse } from '../types/api';

export interface PriceHistoryOptions {
  platform?: Platform;
  granularity?: 'daily' | 'weekly';
}

/** Price history for a product over a date range. */
export function usePriceHistory(
  id: string | undefined,
  opts: PriceHistoryOptions = {},
): UseQueryResult<PriceHistoryResponse, Error> {
  return useQuery({
    queryKey: ['price-history', id, opts],
    queryFn: () => {
      const params = new URLSearchParams();
      if (opts.platform) params.set('platform', opts.platform);
      if (opts.granularity) params.set('granularity', opts.granularity);
      return get<PriceHistoryResponse>(`/products/${id}/price-history?${params.toString()}`);
    },
    enabled: Boolean(id),
  });
}
