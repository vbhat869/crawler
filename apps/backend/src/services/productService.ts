/**
 * Product query business logic. Builds parameterised SQL with JSONB filters and
 * keyset (cursor) pagination, then shapes rows into API responses.
 */
import { sql, type SQL } from 'drizzle-orm';
import { db } from '../db/connection.js';
import { decodeCursor, buildPage, clampLimit } from '../utils/pagination.js';
import { config } from '../config/index.js';
import { productNotFound } from '../utils/errors.js';
import type { Product, PagedResult } from '../types/domain.js';
import type { ProductListQuery } from '../models/schemas.js';

const SIMILARITY_THRESHOLD = 0.3;

type SortKey = 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'relevance';

interface SortDef {
  col: string;
  dir: 'ASC' | 'DESC';
  op: '<' | '>';
  cast: string;
}

/**
 * Sort configuration map. Each entry describes the orderable expression (defined
 * in the base CTE), the SQL direction, the keyset comparison operator, and how to
 * cast the cursor value for comparison.
 */
const SORT_CONFIG: Record<SortKey, SortDef> = {
  newest: { col: 'updated_at', dir: 'DESC', op: '<', cast: '::timestamptz' },
  price_asc: { col: 'best_price', dir: 'ASC', op: '>', cast: '::numeric' },
  price_desc: { col: 'best_price', dir: 'DESC', op: '<', cast: '::numeric' },
  rating: { col: 'best_rating', dir: 'DESC', op: '<', cast: '::numeric' },
  relevance: { col: 'sim', dir: 'DESC', op: '<', cast: '::real' },
};

type ProductRow = Record<string, unknown> & {
  id: number | string;
  best_price?: number | string | null;
  best_rating?: number | string | null;
};

/** Map a DB row into the public product shape (camelCase preserved as stored). */
function shapeProduct(row: ProductRow): Product {
  return {
    id: Number(row.id),
    product_id: row.product_id as string,
    title: row.title as string,
    brand: row.brand as string,
    category: row.category as Product['category'],
    attributes: row.attributes as Product['attributes'],
    platforms: row.platforms as Product['platforms'],
    variants: (row.variants as Product['variants']) || [],
    images: (row.images as string[]) || [],
    enrichment_status: row.enrichment_status as string,
    confidence_scores: (row.confidence_scores as Record<string, number>) || {},
    best_price: row.best_price != null ? Number(row.best_price) : null,
    best_rating: row.best_rating != null ? Number(row.best_rating) : null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

/** List products with filtering, sorting and cursor pagination. */
export async function listProducts(params: ProductListQuery): Promise<PagedResult<Product>> {
  const limit = clampLimit(params.limit, config.pagination);
  const cursor = decodeCursor(params.cursor);

  // --- Build filter WHERE clause (applied inside the base CTE) ---------------
  const filters: SQL[] = [];

  if (params.q) {
    filters.push(
      sql`(similarity(title, ${params.q}) > ${SIMILARITY_THRESHOLD} OR title ILIKE '%' || ${params.q} || '%')`,
    );
  }
  if (params.category) {
    filters.push(sql`category @> ${JSON.stringify({ l1: params.category })}::jsonb`);
  }
  if (params.brand) {
    filters.push(sql`brand = ${params.brand}`);
  }

  const whereSql = filters.length ? sql`WHERE ${sql.join(filters, sql` AND `)}` : sql``;

  // The similarity expression for relevance sorting (only meaningful when q set).
  const simExpr = params.q ? sql`similarity(title, ${params.q})` : sql`0::real`;

  // --- Pick sort: a text search defaults to relevance ranking ----------------
  const sortKey: SortKey =
    params.q && (!params.sort || params.sort === 'newest') ? 'relevance' : (params.sort as SortKey) || 'newest';
  const sort = SORT_CONFIG[sortKey];
  const colSql = sql.raw(sort.col);
  const dirSql = sql.raw(sort.dir);
  const opSql = sql.raw(sort.op);
  const castSql = sql.raw(sort.cast);

  // --- Outer WHERE: best_price range + availability + keyset cursor ----------
  const outerFilters: SQL[] = [];
  if (params.minPrice !== undefined) {
    outerFilters.push(sql`best_price >= ${params.minPrice}`);
  }
  if (params.maxPrice !== undefined) {
    outerFilters.push(sql`best_price <= ${params.maxPrice}`);
  }
  if (params.availability === 'in_stock') {
    outerFilters.push(sql`has_in_stock = true`);
  } else if (params.availability === 'out_of_stock') {
    outerFilters.push(sql`has_in_stock = false`);
  }
  if (cursor) {
    // Keyset: (col OP value) OR (col = value AND id OP id) — stable tie-break on id.
    outerFilters.push(
      sql`(${colSql} ${opSql} ${cursor.value}${castSql} OR (${colSql} = ${cursor.value}${castSql} AND id ${opSql} ${cursor.id}))`,
    );
  }
  const outerWhereSql = outerFilters.length
    ? sql`WHERE ${sql.join(outerFilters, sql` AND `)}`
    : sql``;

  const listQuery = sql`
    WITH base AS (
      SELECT *,
        (SELECT MIN((p->'price'->>'current')::numeric) FROM jsonb_array_elements(platforms) p) AS best_price,
        (SELECT MAX((p->'rating'->>'score')::numeric) FROM jsonb_array_elements(platforms) p) AS best_rating,
        EXISTS (SELECT 1 FROM jsonb_array_elements(platforms) p WHERE p->>'availability' = 'in_stock') AS has_in_stock,
        ${simExpr} AS sim
      FROM products
      ${whereSql}
    )
    SELECT * FROM base
    ${outerWhereSql}
    ORDER BY ${colSql} ${dirSql} NULLS LAST, id ${dirSql}
    LIMIT ${limit + 1}
  `;

  // Total count uses only the base filters (not keyset/price) for stability.
  const countQuery = sql`SELECT COUNT(*)::int AS total FROM products ${whereSql}`;

  const [rowsResult, countResult] = await Promise.all([
    db.execute(listQuery),
    db.execute(countQuery),
  ]);

  const rows = (rowsResult.rows as ProductRow[]).map(shapeProduct);
  const total = Number((countResult.rows[0] as { total: number } | undefined)?.total ?? 0);

  const sortValueOf = (row: Product): unknown => {
    if (sortKey === 'newest') return row.updated_at;
    if (sortKey === 'relevance') return undefined;
    if (sortKey === 'rating') return row.best_rating;
    return row.best_price;
  };

  return buildPage(rows, limit, sortValueOf, total);
}

/**
 * Fetch a single product by its public product_id.
 * @throws {AppError} when not found.
 */
export async function getProductById(id: string): Promise<Product> {
  const result = await db.execute(sql`
    SELECT *,
      (SELECT MIN((p->'price'->>'current')::numeric) FROM jsonb_array_elements(platforms) p) AS best_price,
      (SELECT MAX((p->'rating'->>'score')::numeric) FROM jsonb_array_elements(platforms) p) AS best_rating
    FROM products
    WHERE product_id = ${id}
  `);
  const rows = result.rows as ProductRow[];
  if (rows.length === 0) {
    throw productNotFound(id);
  }
  return shapeProduct(rows[0]!);
}

export interface Facets {
  categories: string[];
  brands: string[];
}

/**
 * Available filter facets, derived from the live data so the UI never offers a
 * brand/category that yields zero results. When `category` is provided, brands
 * are scoped to that category (the basic "brands within the selected category"
 * case). Categories are always the full distinct set so the dropdown is stable.
 */
export async function getFacets(category?: string): Promise<Facets> {
  const brandConds: SQL[] = [sql`brand IS NOT NULL AND brand <> ''`];
  if (category) {
    brandConds.push(sql`category @> ${JSON.stringify({ l1: category })}::jsonb`);
  }
  const brandWhere = sql`WHERE ${sql.join(brandConds, sql` AND `)}`;

  const [catResult, brandResult] = await Promise.all([
    db.execute(sql`
      SELECT DISTINCT category->>'l1' AS l1
      FROM products
      WHERE category->>'l1' IS NOT NULL
      ORDER BY l1
    `),
    db.execute(sql`
      SELECT DISTINCT brand
      FROM products
      ${brandWhere}
      ORDER BY brand
    `),
  ]);

  return {
    categories: (catResult.rows as { l1: string }[]).map((r) => r.l1),
    brands: (brandResult.rows as { brand: string }[]).map((r) => r.brand),
  };
}

/** Fetch multiple products by product_id (used by the compare endpoint). */
export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  // Bind each id as its own scalar parameter -> `IN ($1, $2, ...)`. (Interpolating
  // a JS array directly would expand to a record, which can't cast to varchar[].)
  const idList = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
  const result = await db.execute(sql`
    SELECT *,
      (SELECT MIN((p->'price'->>'current')::numeric) FROM jsonb_array_elements(platforms) p) AS best_price,
      (SELECT MAX((p->'rating'->>'score')::numeric) FROM jsonb_array_elements(platforms) p) AS best_rating
    FROM products
    WHERE product_id IN (${idList})
  `);
  return (result.rows as ProductRow[]).map(shapeProduct);
}
