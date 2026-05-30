/**
 * Product query business logic. Builds parameterised SQL with JSONB filters and
 * keyset (cursor) pagination, then shapes rows into API responses.
 */
import { query } from '../db/postgres.js';
import { decodeCursor, buildPage, clampLimit } from '../utils/pagination.js';
import { config } from '../config/index.js';
import { productNotFound } from '../utils/errors.js';

const SIMILARITY_THRESHOLD = 0.3;

/**
 * Sort configuration map. Each entry describes the orderable expression (defined
 * in the base CTE), the SQL direction, the keyset comparison operator, and how to
 * cast the cursor value for comparison.
 */
const SORT_CONFIG = {
  newest: { col: 'updated_at', dir: 'DESC', op: '<', cast: '::timestamptz' },
  price_asc: { col: 'best_price', dir: 'ASC', op: '>', cast: '::numeric' },
  price_desc: { col: 'best_price', dir: 'DESC', op: '<', cast: '::numeric' },
  rating: { col: 'best_rating', dir: 'DESC', op: '<', cast: '::numeric' },
  relevance: { col: 'sim', dir: 'DESC', op: '<', cast: '::real' },
};

/** Map a DB row into the public product shape (camelCase preserved as stored). */
function shapeProduct(row) {
  return {
    id: Number(row.id),
    product_id: row.product_id,
    title: row.title,
    brand: row.brand,
    category: row.category,
    attributes: row.attributes,
    platforms: row.platforms,
    variants: row.variants || [],
    images: row.images || [],
    enrichment_status: row.enrichment_status,
    confidence_scores: row.confidence_scores || {},
    best_price: row.best_price !== undefined && row.best_price !== null ? Number(row.best_price) : null,
    best_rating: row.best_rating !== undefined && row.best_rating !== null ? Number(row.best_rating) : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * List products with filtering, sorting and cursor pagination.
 * @param {object} params - Parsed query params (see productListQuery schema).
 * @returns {Promise<{ data: object[], pagination: object }>}
 */
export async function listProducts(params) {
  const limit = clampLimit(params.limit, config.pagination);
  const cursor = decodeCursor(params.cursor);

  // --- Build filter WHERE clause (applied inside the base CTE) ---------------
  const filters = [];
  const values = [];
  let i = 0;

  if (params.q) {
    values.push(params.q);
    const p = `$${++i}`;
    filters.push(`(similarity(title, ${p}) > ${SIMILARITY_THRESHOLD} OR title ILIKE '%' || ${p} || '%')`);
  }
  if (params.category) {
    values.push(JSON.stringify({ l1: params.category }));
    filters.push(`category @> $${++i}::jsonb`);
  }
  if (params.brand) {
    values.push(params.brand);
    filters.push(`brand = $${++i}`);
  }

  const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  // The similarity expression for relevance sorting (only meaningful when q set).
  const simExpr = params.q
    ? `similarity(title, $1)`
    : `0::real`;

  // --- Pick sort: a text search defaults to relevance ranking ----------------
  const sortKey = params.q && (!params.sort || params.sort === 'newest')
    ? 'relevance'
    : params.sort || 'newest';
  const sort = SORT_CONFIG[sortKey];

  // --- Outer WHERE: best_price range + availability + keyset cursor ----------
  const outerFilters = [];
  if (params.minPrice !== undefined) {
    values.push(params.minPrice);
    outerFilters.push(`best_price >= $${++i}`);
  }
  if (params.maxPrice !== undefined) {
    values.push(params.maxPrice);
    outerFilters.push(`best_price <= $${++i}`);
  }
  if (params.availability === 'in_stock') {
    outerFilters.push(`has_in_stock = true`);
  } else if (params.availability === 'out_of_stock') {
    outerFilters.push(`has_in_stock = false`);
  }
  if (cursor) {
    values.push(cursor.value);
    const vParam = `$${++i}${sort.cast}`;
    values.push(cursor.id);
    const idParam = `$${++i}`;
    // Keyset: (col OP value) OR (col = value AND id OP id) — stable tie-break on id.
    outerFilters.push(
      `(${sort.col} ${sort.op} ${vParam} OR (${sort.col} = ${vParam} AND id ${sort.op} ${idParam}))`,
    );
  }
  const outerWhereSql = outerFilters.length ? `WHERE ${outerFilters.join(' AND ')}` : '';

  values.push(limit + 1);
  const limitParam = `$${++i}`;

  const sql = `
    WITH base AS (
      SELECT *,
        (SELECT MIN((p->>'price')::numeric) FROM jsonb_array_elements(platforms) p) AS best_price,
        (SELECT MAX((p->>'rating')::numeric) FROM jsonb_array_elements(platforms) p) AS best_rating,
        EXISTS (SELECT 1 FROM jsonb_array_elements(platforms) p WHERE p->>'availability' = 'in_stock') AS has_in_stock,
        ${simExpr} AS sim
      FROM products
      ${whereSql}
    )
    SELECT * FROM base
    ${outerWhereSql}
    ORDER BY ${sort.col} ${sort.dir} NULLS LAST, id ${sort.dir}
    LIMIT ${limitParam};
  `;

  // Total count uses only the base filters (not keyset/price for stability vs. the
  // full result set the user is paging through).
  const countSql = `SELECT COUNT(*)::int AS total FROM products ${whereSql};`;
  const countValues = values.slice(0, filters.length ? filters.length : 0);

  const [rowsResult, countResult] = await Promise.all([
    query(sql, values),
    query(countSql, countValues),
  ]);

  const rows = rowsResult.rows.map(shapeProduct);
  const total = countResult.rows[0]?.total ?? 0;

  const sortValueOf = (row) => {
    if (sortKey === 'newest') return row.updated_at;
    if (sortKey === 'relevance') return undefined;
    if (sortKey === 'rating') return row.best_rating;
    return row.best_price;
  };

  return buildPage(rows, limit, sortValueOf, total);
}

/**
 * Fetch a single product by its public product_id.
 * @param {string} id
 * @returns {Promise<object>}
 * @throws {AppError} when not found.
 */
export async function getProductById(id) {
  const sql = `
    SELECT *,
      (SELECT MIN((p->>'price')::numeric) FROM jsonb_array_elements(platforms) p) AS best_price,
      (SELECT MAX((p->>'rating')::numeric) FROM jsonb_array_elements(platforms) p) AS best_rating
    FROM products
    WHERE product_id = $1;
  `;
  const result = await query(sql, [id]);
  if (result.rows.length === 0) {
    throw productNotFound(id);
  }
  return shapeProduct(result.rows[0]);
}

/**
 * Fetch multiple products by product_id (used by the compare endpoint).
 * @param {string[]} ids
 * @returns {Promise<object[]>}
 */
export async function getProductsByIds(ids) {
  const sql = `
    SELECT *,
      (SELECT MIN((p->>'price')::numeric) FROM jsonb_array_elements(platforms) p) AS best_price,
      (SELECT MAX((p->>'rating')::numeric) FROM jsonb_array_elements(platforms) p) AS best_rating
    FROM products
    WHERE product_id = ANY($1::varchar[]);
  `;
  const result = await query(sql, [ids]);
  return result.rows.map(shapeProduct);
}
