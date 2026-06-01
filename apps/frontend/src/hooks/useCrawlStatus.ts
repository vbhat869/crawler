import {
  useMutation,
  useQuery,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { get, post } from '../api/client';
import type { CrawlStatusResponse, CrawlTriggerBody, CrawlTriggerResponse } from '../types/api';

export interface CrawlStatusFilters {
  platform?: string;
  status?: string;
  q?: string;
  page?: number;
  limit?: number;
}

/**
 * Crawl job status + stats. NO polling — the initial fetch happens on mount and
 * every subsequent refresh is driven by push events from the crawl SSE stream
 * (see useCrawlStream) and the trigger mutation's cache invalidation.
 */
export function useCrawlStatus(
  filters: CrawlStatusFilters = {},
): UseQueryResult<CrawlStatusResponse, Error> {
  return useQuery({
    queryKey: ['crawl-status', filters],
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.platform) params.set('platform', filters.platform);
      if (filters.status) params.set('status', filters.status);
      if (filters.q) params.set('q', filters.q);
      if (filters.page) params.set('page', String(filters.page));
      if (filters.limit) params.set('limit', String(filters.limit));
      return get<CrawlStatusResponse>(`/crawl/status?${params.toString()}`);
    },
    placeholderData: (prev) => prev,
    refetchInterval: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/**
 * Trigger a new crawl job. We deliberately do NOT invalidate the status query
 * here: the trigger endpoint publishes a crawl event on the SSE channel, so the
 * refresh arrives via useCrawlStream like every other state change. This avoids
 * a duplicate refetch for the same "job queued" moment.
 */
export function useTriggerCrawl(): UseMutationResult<
  CrawlTriggerResponse,
  Error,
  CrawlTriggerBody
> {
  return useMutation({
    mutationFn: (body: CrawlTriggerBody) => post<CrawlTriggerResponse>('/crawl/trigger', body),
  });
}
