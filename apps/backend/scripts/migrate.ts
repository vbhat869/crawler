/**
 * Apply SQL migrations in `src/db/migrations/` in filename order.
 *
 * The Postgres container also auto-loads these on first boot via
 * /docker-entrypoint-initdb.d, so this script is for explicit/manual runs
 * (e.g. `docker-compose exec backend npx tsx scripts/migrate.ts`). All DDL uses
 * IF NOT EXISTS, so re-running is safe and idempotent.
 */
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { config } from '../src/config/index.js';

const { Pool } = pg;
const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'db', 'migrations');

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: config.database.connectionString });
  try {
    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
    if (files.length === 0) {
      console.log('[migrate] no .sql migrations found');
      return;
    }
    for (const file of files) {
      const sqlText = await readFile(join(MIGRATIONS_DIR, file), 'utf8');
      process.stdout.write(`[migrate] applying ${file} ... `);
      await pool.query(sqlText);
      console.log('done');
    }
    console.log(`[migrate] applied ${files.length} migration(s)`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[migrate] failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
