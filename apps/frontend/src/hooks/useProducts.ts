import {
  useInfiniteQuery,
  useQuery,
  type UseInfiniteQueryResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { get } from '../api/client';
import type {
  ProductFilters,
  ProductListResponse,
  ProductDetailResponse,
  FacetsResponse,
} from '../types/api';

/** Infinite (cursor-paginated) product list with filters. */
export function useProducts(
  filters: ProductFilters = {},
): UseInfiniteQueryResult<{ pages: ProductListResponse[]; pageParams: unknown[] }, Error> {
  return useInfiniteQuery({
    queryKey: ['products', filters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams();
      (Object.entries(filters) as [string, unknown][]).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
      });
      if (pageParam) params.set('cursor', pageParam);
      return get<ProductListResponse>(`/products?${params.toString()}`);
    },
    getNextPageParam: (lastPage) =>
      lastPage.pagination?.has_more ? lastPage.pagination.next_cursor : undefined,
  });
}

/**
 * Available filter facets. Brands are scoped to `category` so the panel never
 * offers a brand that yields zero results for the selected category.
 */
export function useFacets(category?: string): UseQueryResult<FacetsResponse, Error> {
  return useQuery({
    queryKey: ['facets', category ?? 'all'],
    queryFn: () => {
      const params = new URLSearchParams();
      if (category) params.set('category', category);
      const qs = params.toString();
      return get<FacetsResponse>(`/products/facets${qs ? `?${qs}` : ''}`);
    },
    staleTime: 5 * 60_000,
  });
}

/** Single product detail. */
export function useProduct(id: string | undefined): UseQueryResult<ProductDetailResponse, Error> {
  return useQuery({
    queryKey: ['product', id],
    queryFn: () => get<ProductDetailResponse>(`/products/${id}`),
    enabled: Boolean(id),
  });
}
