#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Run SQL migrations against the running PostgreSQL container.
# Useful when re-applying schema without recreating the volume.
# ---------------------------------------------------------------------------
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MIGRATIONS_DIR="$ROOT_DIR/backend/src/db/migrations"

PG_USER="${POSTGRES_USER:-rubick}"
PG_DB="${POSTGRES_DB:-rubick_catalog}"

echo "==> Applying migrations from $MIGRATIONS_DIR"
for migration in "$MIGRATIONS_DIR"/*.sql; do
  echo "    applying $(basename "$migration")"
  docker exec -i rubick-postgres psql -U "$PG_USER" -d "$PG_DB" < "$migration"
done

echo "==> Migrations applied."
