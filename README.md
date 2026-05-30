# Multi-Platform Catalog Intelligence Engine

A retail-SaaS prototype that ingests product data from multiple eCommerce
platforms (Amazon, Flipkart, Myntra), **normalises** and **enriches** it with AI,
**deduplicates** the same physical product across platforms, **tracks prices**
over time, and serves everything through a cached API and a React dashboard.

The system is split into three services — a Fastify API (Node.js), an ML service
(Python/FastAPI) for enrichment + dedup, and a React/Vite dashboard — backed by
PostgreSQL and Redis. The whole stack comes up with a single
`docker compose up --build`, after which one seed command populates 50 realistic
products with 6 months of daily price history.

---

## Architecture

```mermaid
flowchart LR
  subgraph Client
    FE[React + Vite Dashboard<br/>:5173]
  end
  subgraph API[Fastify Backend :3001]
    R[Routes]
    C[Redis Cache Middleware]
    RL[Sliding-window Rate Limiter]
  end
  subgraph ML[FastAPI ML Service :8000]
    EN[Rule Engine + LLM fallback]
    DD[6-stage Dedup Pipeline]
  end
  PG[(PostgreSQL 16<br/>pg_trgm)]
  RD[(Redis 7<br/>cache + pub/sub)]

  FE -->|/api/* proxy| R
  R --> C --> RD
  R --> RL --> RD
  R --> PG
  R -. SSE price stream .-> FE
  R <-->|enrich / dedup| ML
  ML --> PG
```

**Request lifecycle:** every request gets an `X-Request-ID`, passes the
sliding-window rate limiter, and read endpoints consult Redis first
(`X-Cache: HIT|MISS`) before touching PostgreSQL. The SSE endpoint publishes
synthetic price changes through Redis pub/sub so the dashboard updates live.

---

## Quick Start

Requirements: Docker + Docker Compose.

```bash
# 1. From the repo root, bring up postgres, redis, backend, ml-service, frontend
cp .env.example .env
docker compose up --build

# 2. In another terminal, seed the database (50 products + 6 months of prices)
docker exec rubick-backend node scripts/seed.js
```

Or run the all-in-one helper:

```bash
./scripts/setup.sh
```

Then open:

| Service      | URL                                   |
| ------------ | ------------------------------------- |
| Dashboard    | http://localhost:5173                 |
| Backend API  | http://localhost:3001/api/health      |
| ML service   | http://localhost:8000/api/ml/health   |
| Cache stats  | http://localhost:3001/api/debug/cache-stats |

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
# Trigger a crawl
curl -X POST http://localhost:3001/api/crawl/trigger \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://www.amazon.in/product/abc","platform":"amazon"}'

# Job status + aggregate stats
curl "http://localhost:3001/api/crawl/status?status=complete"
```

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
| API          | **Fastify** (not Express)           | ~2x throughput, schema-first, built-in pino logging |
| Validation   | **Zod**                             | Runtime request validation with precise error messages |
| DB           | **PostgreSQL 16 + pg_trgm**         | JSONB for flexible product shape; trigram index for fuzzy search |
| Cache/PubSub | **Redis 7 (ioredis)**               | Sub-ms reads + pub/sub powering the SSE stream |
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
# Backend (Jest + Supertest-style fastify.inject) — runs with no external infra
cd backend && npm install && npm test        # 14 tests

# ML service (pytest)
cd ml-service && python -m venv .venv && source .venv/bin/activate
pip install pytest rapidfuzz numpy pydantic   # light deps are enough for the suite
pytest -q                                      # 28 tests
```

Backend tests mock Redis/Postgres so they run anywhere; ML tests cover the rule
engine, the full dedup decision (including the flagship match), and size
conversions.

---

## V1 → V2 Scaling Path

| Concern        | V1 (this prototype)                 | V2 (production)                                            |
| -------------- | ----------------------------------- | ---------------------------------------------------------- |
| Crawling       | Simulated jobs in `crawl_jobs`      | Real distributed crawlers + BullMQ/SQS queue with DLQ      |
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
├── backend/        Fastify API (routes, services, middleware, db, seed, tests)
├── ml-service/     FastAPI ML service (enrichment, dedup, utils, tests)
├── frontend/       React + Vite dashboard (pages, components, hooks)
├── scripts/        setup.sh, run-migrations.sh
├── docker-compose.yml
└── .env.example
```

See each service's source for JSDoc/docstring-level documentation of every route,
service function, and pipeline stage.
