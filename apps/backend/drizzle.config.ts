import { defineConfig } from 'drizzle-kit';

/**
 * Drizzle Kit config. `0001_init.sql` is the hand-authored baseline applied at
 * container boot; `drizzle-kit generate` emits incremental migrations from
 * `src/db/schema.ts` into the same folder for future schema changes.
 */
export default defineConfig({
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ||
      'postgresql://rubick:rubick123@localhost:5432/rubick_catalog',
  },
  verbose: true,
  strict: true,
});
