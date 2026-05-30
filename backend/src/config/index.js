/**
 * Centralised runtime configuration. All environment access funnels through
 * here so the rest of the codebase never reads `process.env` directly.
 */

/** Parse an integer env var with a fallback. */
function intEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: intEnv('PORT', 3001),
  host: process.env.HOST || '0.0.0.0',

  database: {
    connectionString:
      process.env.DATABASE_URL ||
      'postgresql://rubick:rubick123@localhost:5432/rubick_catalog',
    // pgBouncer-style pooling tuned for a small prototype workload.
    max: intEnv('PG_POOL_MAX', 20),
    idleTimeoutMillis: intEnv('PG_IDLE_TIMEOUT_MS', 30000),
    connectionTimeoutMillis: intEnv('PG_CONNECT_TIMEOUT_MS', 5000),
  },

  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },

  mlService: {
    url: process.env.ML_SERVICE_URL || 'http://localhost:8000',
  },

  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
  },

  // Cache TTLs (seconds) keyed by resource. Centralised so they are easy to tune.
  cacheTtl: {
    productList: 300,
    productDetail: 60,
    compare: 120,
    priceHistory: 120,
    competitiveIntel: 600,
  },

  rateLimit: {
    windowSeconds: 60,
    maxRequests: 100,
  },

  pagination: {
    defaultLimit: 20,
    maxLimit: 100,
  },
};
