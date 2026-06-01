import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { get } from '../api/client';
import type { CompareResponse } from '../types/api';

/** Compare up to 5 products by id. */
export function useCompare(ids: string[] = []): UseQueryResult<CompareResponse, Error> {
  return useQuery({
    queryKey: ['compare', [...ids].sort()],
    queryFn: () => get<CompareResponse>(`/products/compare?ids=${ids.join(',')}`),
    enabled: ids.length > 0,
  });
}
