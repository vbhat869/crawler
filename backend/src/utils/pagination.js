/**
 * Cursor-based pagination helpers.
 *
 * We deliberately use keyset (cursor) pagination rather than OFFSET/LIMIT so that
 * page reads stay O(limit) regardless of how deep the user scrolls, and results
 * remain stable while rows are inserted. The cursor encodes the sort key of the
 * last row seen plus the row's `id` as a tie-breaker.
 */
import { validationError } from './errors.js';

/**
 * Encode a cursor object into an opaque base64 string.
 * @param {{ value: unknown, id: number }} cursor
 * @returns {string}
 */
export function encodeCursor(cursor) {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

/**
 * Decode an opaque base64 cursor. Returns null when no cursor supplied.
 * @param {string|undefined} raw
 * @returns {{ value: unknown, id: number }|null}
 */
export function decodeCursor(raw) {
  if (!raw) return null;
  try {
    const json = Buffer.from(raw, 'base64url').toString('utf8');
    const parsed = JSON.parse(json);
    if (typeof parsed !== 'object' || parsed === null || !('id' in parsed)) {
      throw new Error('malformed');
    }
    return parsed;
  } catch {
    throw validationError('Invalid pagination cursor');
  }
}

/**
 * Clamp a requested limit into the allowed range.
 * @param {unknown} requested
 * @param {{ defaultLimit: number, maxLimit: number }} bounds
 * @returns {number}
 */
export function clampLimit(requested, bounds) {
  const n = Number.parseInt(requested, 10);
  if (Number.isNaN(n) || n <= 0) return bounds.defaultLimit;
  return Math.min(n, bounds.maxLimit);
}

/**
 * Build the pagination response envelope from a fetched page of rows.
 * The query should fetch `limit + 1` rows so we can detect `has_more`.
 *
 * @param {Array<object>} rows - Rows fetched (may contain the extra sentinel row).
 * @param {number} limit - Requested page size.
 * @param {(row: object) => unknown} sortValueOf - Extracts the sort key for the cursor.
 * @param {number} total - Total row count for the query.
 * @returns {{ data: object[], pagination: { next_cursor: string|null, has_more: boolean, total: number } }}
 */
export function buildPage(rows, limit, sortValueOf, total) {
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
