/** API envelope + pagination types shared by backend + frontend. */

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    next_cursor: string | null;
    has_more: boolean;
    total: number;
  };
  meta: {
    cache_hit: boolean;
    request_id: string;
  };
}

/** Standard error envelope returned by every failing endpoint. */
export interface ApiError {
  error: {
    code: string;
    message: string;
    request_id: string;
  };
}
