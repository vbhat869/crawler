/**
 * Drizzle ORM database handle, built over the shared `pg.Pool`.
 *
 * We reuse the existing pool (see `postgres.ts`) so connection management,
 * health checks, and graceful shutdown stay in one place while services get a
 * type-safe Drizzle query builder via `db`.
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { pool } from './postgres.js';
import * as schema from './schema.js';

export const db = drizzle(pool, { schema });

export type Database = typeof db;
export { schema };
