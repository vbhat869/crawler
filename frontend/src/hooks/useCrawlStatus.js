import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { get, post } from '../api/client.js';

/**
 * Crawl job status + stats, auto-refreshed every 30s.
 * @param {{ platform?: string, status?: string }} [filters]
 */
export function useCrawlStatus(filters = {}) {
  return useQuery({
    queryKey: ['crawl-status', filters],
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.platform) params.set('platform', filters.platform);
      if (filters.status) params.set('status', filters.status);
      return get(`/crawl/status?${params.toString()}`);
    },
    refetchInterval: 30_000,
  });
}

/** Trigger a new crawl job. */
export function useTriggerCrawl() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => post('/crawl/trigger', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crawl-status'] });
    },
  });
}
