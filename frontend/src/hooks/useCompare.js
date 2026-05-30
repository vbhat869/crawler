import { useQuery } from '@tanstack/react-query';
import { get } from '../api/client.js';

/**
 * Compare up to 5 products by id.
 * @param {string[]} ids
 */
export function useCompare(ids = []) {
  return useQuery({
    queryKey: ['compare', [...ids].sort()],
    queryFn: () => get(`/products/compare?ids=${ids.join(',')}`),
    enabled: ids.length > 0,
  });
}
