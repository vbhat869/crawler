/** Shared PostgreSQL pool + Redis client for the crawler service. */
import pg from 'pg';
import { Redis } from 'ioredis';
import { env } from '../config/env.js';

export const pool = new pg.Pool({ connectionString: env.databaseUrl, max: 4 });

export const redis = new Redis(env.redisUrl, { maxRetriesPerRequest: null });

/** Close DB + Redis connections on shutdown. */
export async function closeDb(): Promise<void> {
  await pool.end().catch(() => undefined);
  redis.disconnect();
}
