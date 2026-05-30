#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# One-command setup for the Multi-Platform Catalog Intelligence Engine.
# Spins up all services and seeds the database with realistic demo data.
# ---------------------------------------------------------------------------
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ ! -f .env ]; then
  echo "==> No .env found, copying from .env.example"
  cp .env.example .env
fi

echo "==> Building and starting all services (postgres, redis, backend, ml-service, frontend)"
docker compose up --build -d

echo "==> Waiting for the backend to become healthy..."
for i in $(seq 1 30); do
  if curl -sf http://localhost:3001/api/health >/dev/null 2>&1; then
    echo "    backend is up."
    break
  fi
  sleep 2
done

echo "==> Seeding PostgreSQL with 50 products + 6 months of price history"
docker exec rubick-backend node scripts/seed.js

echo ""
echo "============================================================"
echo " Setup complete!"
echo "   Frontend     : http://localhost:5173"
echo "   Backend API  : http://localhost:3001/api/health"
echo "   ML service   : http://localhost:8000/api/ml/health"
echo "============================================================"
