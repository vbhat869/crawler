/**
 * PostgreSQL connection pool. A single shared `pg.Pool` provides pgBouncer-style
 * connection reuse so we never open a socket per request.
 */
import pg from 'pg';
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
 * @param {string} text - SQL text with `$1`-style placeholders.
 * @param {Array<unknown>} [params] - Bound parameters.
 * @returns {Promise<import('pg').QueryResult>}
 */
export function query(text, params) {
  return pool.query(text, params);
}

/** Verify connectivity for the health check. */
export async function ping() {
  const result = await pool.query('SELECT 1 AS ok');
  return result.rows[0]?.ok === 1;
}

/** Gracefully drain the pool on shutdown. */
export async function closePool() {
  await pool.end();
}
