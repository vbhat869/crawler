/**
 * PostgreSQL connection pool. A single shared `pg.Pool` provides pgBouncer-style
 * connection reuse so we never open a socket per request.
 */
import pg, { type QueryResult, type QueryResultRow } from 'pg';
import { config } from '../config/index.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.database.connectionString,
  max: config.database.max,
  idleTimeoutMillis: config.database.idleTimeoutMillis,
  connectionTimeoutMillis: config.database.connectionTimeoutMillis,
});

pool.on('error', (err) => {
  // Unexpected error on an idle client — log and let the pool recover.
  // eslint-disable-next-line no-console
  console.error('Unexpected PostgreSQL pool error', err);
});

/**
 * Run a parameterised query against the pool.
 * @param text - SQL text with `$1`-style placeholders.
 * @param params - Bound parameters.
 */
export function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params as never[]);
}

/** Verify connectivity for the health check. */
export async function ping(): Promise<boolean> {
  const result = await pool.query<{ ok: number }>('SELECT 1 AS ok');
  return result.rows[0]?.ok === 1;
}

/** Gracefully drain the pool on shutdown. */
export async function closePool(): Promise<void> {
  await pool.end();
}
