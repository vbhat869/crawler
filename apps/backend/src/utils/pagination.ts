/**
 * Cursor-based pagination helpers.
 *
 * We deliberately use keyset (cursor) pagination rather than OFFSET/LIMIT so that
 * page reads stay O(limit) regardless of how deep the user scrolls, and results
 * remain stable while rows are inserted. The cursor encodes the sort key of the
 * last row seen plus the row's `id` as a tie-breaker.
 */
import { validationError } from './errors.js';
import type { CursorPayload, PagedResult } from '../types/domain.js';

/** Encode a cursor object into an opaque base64 string. */
export function encodeCursor(cursor: CursorPayload): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

/** Decode an opaque base64 cursor. Returns null when no cursor supplied. */
export function decodeCursor(raw: string | undefined): CursorPayload | null {
  if (!raw) return null;
  try {
    const json = Buffer.from(raw, 'base64url').toString('utf8');
    const parsed = JSON.parse(json) as Partial<CursorPayload>;
    if (typeof parsed !== 'object' || parsed === null || !('id' in parsed)) {
      throw new Error('malformed');
    }
    return parsed as CursorPayload;
  } catch {
    throw validationError('Invalid pagination cursor');
  }
}

/** Clamp a requested limit into the allowed range. */
export function clampLimit(
  requested: unknown,
  bounds: { defaultLimit: number; maxLimit: number },
): number {
  const n = Number.parseInt(String(requested), 10);
  if (Number.isNaN(n) || n <= 0) return bounds.defaultLimit;
  return Math.min(n, bounds.maxLimit);
}

/**
 * Build the pagination response envelope from a fetched page of rows.
 * The query should fetch `limit + 1` rows so we can detect `has_more`.
 *
 * @param rows - Rows fetched (may contain the extra sentinel row).
 * @param limit - Requested page size.
 * @param sortValueOf - Extracts the sort key for the cursor.
 * @param total - Total row count for the query.
 */
export function buildPage<T extends { id: number }>(
  rows: T[],
  limit: number,
  sortValueOf: (row: T) => unknown,
  total: number,
): PagedResult<T> {
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  const last = data[data.length - 1];
  const nextCursor =
    hasMore && last
      ? encodeCursor({ value: sortValueOf(last), id: Number(last.id) })
      : null;

  return {
    data,
    pagination: { next_cursor: nextCursor, has_more: hasMore, total },
  };
}
