import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { get } from '../api/client.js';

/**
 * Infinite (cursor-paginated) product list with filters.
 * @param {object} filters - { q, category, brand, minPrice, maxPrice, availability, sort }
 */
export function useProducts(filters = {}) {
  return useInfiniteQuery({
    queryKey: ['products', filters],
    initialPageParam: null,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') params.set(k, v);
      });
      if (pageParam) params.set('cursor', pageParam);
      return get(`/products?${params.toString()}`);
    },
    getNextPageParam: (lastPage) =>
      lastPage.pagination?.has_more ? lastPage.pagination.next_cursor : undefined,
  });
}

/** Single product detail. */
export function useProduct(id) {
  return useQuery({
    queryKey: ['product', id],
    queryFn: () => get(`/products/${id}`),
    enabled: Boolean(id),
  });
}
