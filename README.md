# Multi-Platform Catalog Intelligence Engine

A retail-SaaS prototype that ingests product data from multiple eCommerce
platforms (Amazon, Flipkart, and the books.toscrape.com sandbox), **normalises**
and **enriches** it with AI,
**deduplicates** the same physical product across platforms, **tracks prices**
over time, and serves everything through a cached API and a React dashboard.

The system is a **monorepo** (`apps/*` + `packages/shared`) split into four
services — a Fastify API (Node.js + Drizzle ORM), an ML service (Python/FastAPI)
for enrichment + dedup, a **real Playwright crawler**, and a React/Vite dashboard
— backed by PostgreSQL and Redis. The whole stack comes up with a single
`docker compose up --build`, after which one seed command populates 50 realistic
products with 6 months of daily price history. Triggering a crawl from the
dashboard runs a genuine headless-Chromium crawl whose results land in the same
catalog.

---

## Architecture

```mermaid
flowchart LR
  subgraph Client
    FE[React + Vite Dashboard<br/>:5173]
  end
  subgraph API[Fastify Backend :3001<br/>Drizzle ORM]
    R[Routes]
    C[Redis Cache Middleware]
    RL[Sliding-window Rate Limiter]
  end
  subgraph ML[FastAPI ML Service :8000]
    EN[Rule Engine + LLM fallback]
    DD[6-stage Dedup Pipeline]
  end
  subgraph CR[Playwright Crawler]
    CW[Poll crawl_jobs → headless Chromium]
    RES[Retry · Circuit breaker · DOM drift · Rate limit]
  end
  PG[(PostgreSQL 16<br/>pg_trgm · pgcrypto)]
  RD[(Redis 7<br/>cache + pub/sub)]

  FE -->|/api/* proxy| R
  R --> C --> RD
  R --> RL --> RD
  R --> PG
  R -. SSE price stream .-> FE
  R <-->|enrich / dedup| ML
  ML --> PG
  R -->|insert pending job| PG
  CW -->|claim job FOR UPDATE SKIP LOCKED| PG
  CW -->|UPSERT crawled products| PG
  CW --> RD
  CW -->|trigger enrichment| R
```

**Request lifecycle:** every request gets an `X-Request-ID`, passes the
sliding-window rate limiter, and read endpoints consult Redis first
(`X-Cache: HIT|MISS`) before touching PostgreSQL. The SSE endpoint publishes
synthetic price changes through Redis pub/sub so the dashboard updates live.

### What's real vs. simulated

- **Real (the core requirement):** the `crawler` service is a genuine
  Playwright/Chromium browser that navigates live listing/detail pages, extracts
  products, and writes them into the catalog. Everything downstream runs on that
  real data — enrichment writes normalised attributes back onto the row, dedup,
  caching, rate limiting, and the crawl-lifecycle SSE. `books.toscrape.com` works
  end-to-end every time; Amazon/Flipkart work when not blocked (see
  [Anti-blocking](#anti-blocking)) and otherwise DLQ with a clear reason.
- **Simulated (deliberately, for the demo, and disclosed):**
  1. `simulate-prices.ts` feeds the `/api/stream/prices` ticker — real
     marketplaces are rate-limited/blocked, so we don't re-crawl them every ~15s
     just to animate a chart. Real price movement comes from re-running crawls.
  2. The initial **50 seed products + 6 months of price history** are
     faker-generated demo data. Seed and real crawled rows coexist in the same
     tables (seed ids look like `PRD00001`; crawled ids are content hashes).

---

## Quick Start

Requirements: Docker + Docker Compose.

```bash
# 1. From the repo root, bring up postgres, redis, backend, ml-service, crawler, frontend
cp .env.example .env
docker compose up --build -d

# 2. Apply migrations (also auto-applied by postgres on first boot) + seed
docker compose exec backend npx tsx scripts/migrate.ts
docker compose exec backend npx tsx scripts/seed.ts

# 3. Start the live price simulator (drives the SSE stream)
docker compose exec -d backend npx tsx scripts/simulate-prices.ts
```

> All Node services are TypeScript and run in watch mode in containers
> (`tsx watch` / `vite`); source is bind-mounted so edits hot-reload. The crawler
> uses the official Playwright image (Chromium pre-installed).

Then open:

| Service      | URL                                   |
| ------------ | ------------------------------------- |
| Dashboard    | http://localhost:5173                 |
| Backend API  | http://localhost:3001/api/health      |
| ML service   | http://localhost:8000/api/ml/health   |
| Cache stats  | http://localhost:3001/api/debug/cache-stats |
| PostgreSQL   | localhost:**5433** (mapped to avoid clashing with a local Postgres) |

---

## API Documentation

All responses include an `X-Request-ID` header and a `meta.request_id` field.
Read endpoints include `X-Cache: HIT|MISS`.

### Products

```bash
# List products (filter, sort, cursor pagination)
curl "http://localhost:3001/api/products?category=Footwear&sort=price_asc&limit=10"

# Fuzzy search (pg_trgm)
curl "http://localhost:3001/api/products?q=airmax"

# Filter by brand + price + availability
curl "http://localhost:3001/api/products?brand=Nike&maxPrice=10000&availability=in_stock"

# Next page (use pagination.next_cursor from the previous response)
curl "http://localhost:3001/api/products?cursor=<base64cursor>"

# Single product
curl "http://localhost:3001/api/products/PRD00001"
```

### Compare

```bash
curl "http://localhost:3001/api/products/compare?ids=PRD00001,PRD00002,PRD00003"
```

### Price history

```bash
curl "http://localhost:3001/api/products/PRD00001/price-history?granularity=weekly"
curl "http://localhost:3001/api/products/PRD00001/price-history?platform=amazon"
```

### Competitive intelligence

```bash
curl "http://localhost:3001/api/competitive-intel"
```

### Crawl jobs

```bash
# Trigger a real crawl (a search/listing URL for the chosen platform)
curl -X POST http://localhost:3001/api/crawl/trigger \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://www.amazon.in/s?k=nike+shoes","platform":"amazon"}'

# Job status + aggregate stats
curl "http://localhost:3001/api/crawl/status?status=complete"

# Live job lifecycle (SSE) — pushes a `crawl-change` event on every job change
curl -N "http://localhost:3001/api/crawl/stream"
```

The dedicated **`crawler`** service (its own container) polls `crawl_jobs` every
10s, claims a pending job with `FOR UPDATE SKIP LOCKED`, drives a real headless
Chromium crawl (retry with exponential backoff, per-domain circuit breaker, DOM
drift detection, rate limiting), and UPSERTs the extracted products into the same
`products` table. It then calls the ML service to enrich each new product and
**writes the normalised result back onto the row** (brand, category, attributes,
confidence), flipping `enrichment_status` from `pending` to `complete`/`partial`.
The job advances `pending → running → complete/failed/dlq`, publishing a
`crawl-change` SSE event at each transition. Seed + crawled data coexist.
`books.toscrape.com` is included as a reliable, anti-bot-free demo target
alongside the Amazon/Flipkart configs.

#### Anti-blocking

Real marketplaces actively block automated traffic. The crawler ships three
layers to push back, plus an honest escape hatch:

1. **Fingerprint masking** — launches Chromium through `playwright-extra` with the
   `puppeteer-extra-plugin-stealth` evasions (hides `navigator.webdriver`, patches
   WebGL/canvas/codecs/chrome-runtime, etc.) on top of rotated User-Agents and a
   realistic `en-IN` locale/timezone. Toggle with `STEALTH=true|false`.
2. **Proxy rotation** — set `PROXY_URLS` to a comma-separated pool; each browser
   context picks the next proxy (round-robin), so requests spread across many IPs
   instead of one blockable datacenter address. Empty = direct connection.
3. **Challenge classification** — `detectChallenge()` recognises CAPTCHA / Cloudflare
   "Just a moment…" / access-denied / HTTP 403·429·503 responses and raises a
   `ChallengeError`. These are **non-retryable** (the same IP will just be blocked
   again), so the job goes straight to the DLQ with a `blocked:<type>` reason
   instead of burning the retry budget.

> Reality check: a fully reliable bypass of Amazon/Flipkart needs paid
> **residential/mobile proxies** and/or a managed unblock + CAPTCHA-solving
> provider — and it violates their ToS. The legitimate path is the official
> Product Advertising / Affiliate APIs. This service is built to *plug those in*
> (drop a provider URL into `PROXY_URLS`) and to **degrade gracefully** (DLQ with a
> clear reason) rather than pretend blocking never happens. `books.toscrape.com`
> stays as the always-works end-to-end demo.

### Live price stream (SSE)

```bash
curl -N "http://localhost:3001/api/stream/prices"
# emits `event: price-change` every ~15s
```

### Health & cache stats

```bash
curl "http://localhost:3001/api/health"
curl "http://localhost:3001/api/debug/cache-stats"
```

### ML service (called by the backend, or directly)

```bash
# Enrich (rule-based; LLM fallback only if OPENAI_API_KEY is set)
curl -X POST http://localhost:8000/api/ml/enrich \
  -H 'Content-Type: application/json' \
  -d '{"products":[{"title":"Nike Air Max 270 React Blk Mesh Unisex Sz 42 Running"}]}'

# Check if two listings are the same product (the flagship demo)
curl -X POST http://localhost:8000/api/ml/dedup/check \
  -H 'Content-Type: application/json' \
  -d '{"product_a":{"title":"Nike Air Max Black 42","brand":"Nike","category":{"l1":"Footwear"}},
       "product_b":{"title":"Nike Airmax Shoes Size 8 Black","brand":"Nike","category":{"l1":"Footwear"}}}'
# -> { "is_match": true, ... }
```

---

## Tech Stack & Rationale

| Layer        | Choice                              | Why |
| ------------ | ----------------------------------- | --- |
| Monorepo     | **npm workspaces** (`apps/*` + `packages/shared`) | One shared type contract across backend + frontend |
| API          | **Fastify** (not Express)           | ~2x throughput, schema-first, built-in pino logging |
| ORM/DB       | **Drizzle ORM** over PostgreSQL 16 + pg_trgm | Type-safe schema + query builder; raw `sql` escape hatch for tuned JSONB/CTE analytics |
| Validation   | **Zod**                             | Runtime request validation with precise error messages |
| Cache/PubSub | **Redis 7 (ioredis)**               | Sub-ms reads + pub/sub powering the SSE stream |
| Crawler      | **Playwright (Chromium)**           | Real headless browser crawl with resilience patterns |
| ML           | **Python / FastAPI**                | Best ecosystem for spaCy, rapidfuzz, sentence-transformers |
| Dedup        | **rapidfuzz + sentence-transformers** | Cheap fuzzy first, semantic confirm only for candidates |
| Frontend     | **React + Vite + TanStack Query**   | Fast HMR; declarative server-state caching & infinite scroll |
| Charts       | **Recharts**                        | Composable price-history & comparison charts |

---

## ML Pipeline

The ML service is **rule-based first, LLM-optional**. It runs end-to-end with no
API key — the LLM only augments low-confidence cases.

### Enrichment (`enrichment/`)

1. **Rule engine** (`rule_engine.py`) — the primary, zero-cost path. Extracts
   brand (known-brand list + spaCy NER backup), colors (200+ synonym map),
   material, gender, size (EU/US/UK/alpha/volume regex), and a 3-level category
   from a keyword decision tree, with per-field confidence scores. It also emits a
   clean `standardised_title` (e.g. *"Nike Air Max 270 React Blk Mesh Unisex Sz
   42 Running"* → *"Nike Air Max 270 React Black Mesh"*).
2. **Confidence check** — if any critical field (brand/category/color) scores
   `< 0.7`, the product is queued for the LLM.
3. **LLM fallback** (`llm_fallback.py`) — batches up to 20 products to
   GPT-4o-mini. **Skipped entirely if `OPENAI_API_KEY` is unset.**
4. **Merge** — LLM output overrides only the low-confidence fields.

### Deduplication (`dedup/`) — 6 stages

1. **Block** by `(brand, category.l1)` — only compare within a group.
2. **Normalise sizes** to canonical form (EU 42 ↔ US 8.5 ↔ UK 8).
3. **Clean titles** — lowercase, expand abbreviations, drop stopwords + sizes.
4. **rapidfuzz** `token_sort/set_ratio`: `≥ 85` = match, `65–84` = candidate.
5. **Embeddings** confirm candidates via cosine similarity (`≥ 0.88`). Falls back
   to a lexical score if the transformer model isn't downloaded.
6. **Emit** matches with confidence + the deciding method.

> Demo moment: *"Nike Air Max Black 42"* and *"Nike Airmax Shoes Size 8 Black"*
> are correctly detected as the **same** product.

The spaCy and sentence-transformer models are **optional** — the service detects
their absence and degrades gracefully to its lookup tables + lexical similarity.

---

## Testing

```bash
# Install all workspaces once from the repo root
npm install

# Backend (Vitest + fastify.inject) — runs with no external infra
npm test --workspace apps/backend             # 14 tests
npm run typecheck --workspaces --if-present   # strict tsc across all apps

# Crawler (Vitest) — extractor, DOM-drift, challenge detection
npm test --workspace apps/crawler             # 18 tests

# ML service (pytest)
cd apps/ml-service && python -m venv .venv && source .venv/bin/activate
pip install pytest rapidfuzz numpy pydantic   # light deps are enough for the suite
pytest -q                                      # rule engine, dedup, size conversion
```

> Tip: if your local npm is pointed at a private registry that can't resolve,
> install against the public one: `npm install --registry https://registry.npmjs.org`.

Backend tests mock Redis/Postgres so they run anywhere; ML tests cover the rule
engine, the full dedup decision (including the flagship match), and size
conversions.

---

## V1 → V2 Scaling Path

| Concern        | V1 (this prototype)                 | V2 (production)                                            |
| -------------- | ----------------------------------- | ---------------------------------------------------------- |
| Crawling       | Real Playwright crawler polling `crawl_jobs` | Horizontally-scaled crawler fleet + BullMQ/SQS queue, proxy rotation |
| Pagination     | Cursor (keyset) — already V2-ready  | Same; add cursor signing                                   |
| Caching        | Redis read-through, manual TTL      | + cache stampede protection, tag-based invalidation        |
| Dedup          | Pairwise within blocks              | ANN index (FAISS/pgvector) for sub-linear candidate lookup |
| Enrichment     | Sync rule + optional LLM            | Async enrichment workers, embedding store, human-in-loop   |
| Price history  | Daily rows in one table             | TimescaleDB hypertable / partitioning + rollups            |
| Streaming      | SSE + Redis pub/sub (demo ticker)   | Kafka topic of real price events fanned out via SSE/WS     |
| Auth           | None                                | API keys / OAuth, per-tenant rate limits                   |

---

## Project Structure

```
rubick-catalog-engine/
├── package.json            npm-workspace root
├── tsconfig.base.json      shared TS config
├── docker-compose.yml
├── .env.example
├── packages/
│   └── shared/             shared types + constants (Product, CrawlJob, platforms, categories)
└── apps/
    ├── backend/            Fastify API — routes, services, Drizzle (db/schema.ts,
    │                       connection.ts), middleware, scripts (migrate/seed/simulate), tests
    ├── crawler/            Playwright crawler — config/sites, core (browser/crawler/extractor),
    │                       resilience (retry/circuitBreaker/domDrift/rateLimiter), storage, tests
    ├── ml-service/         FastAPI ML service — enrichment, dedup, tests
    └── frontend/           React + Vite dashboard — pages, components, hooks
```

See each service's source for JSDoc/docstring-level documentation of every route,
service function, and pipeline stage.
