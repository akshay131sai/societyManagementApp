#!/usr/bin/env bash
set -euo pipefail

CONTAINER="${CONTAINER:-nestflow-postgres}"
DB_USER="${DB_USER:-nestflow}"
CENTRAL_DB="${CENTRAL_DB:-nestflow_platform}"
SKIP_ALEMBIC="${SKIP_ALEMBIC:-0}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
DUMP_DIR="$SCRIPT_DIR/dumps"

if [[ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null || true)" != "true" ]]; then
  echo "ERROR: Container '$CONTAINER' is not running. Start it with: docker compose -f infrastructure/docker-compose.yml up -d" >&2
  exit 1
fi

shopt -s nullglob
SQL_FILES=("$DUMP_DIR/$CENTRAL_DB.sql")
for f in "$DUMP_DIR"/nestflow_society_*.sql; do
  SQL_FILES+=("$f")
done

if [[ ${#SQL_FILES[@]} -eq 0 ]]; then
  echo "ERROR: No SQL dump files found in '$DUMP_DIR'." >&2
  exit 1
fi

for sql_path in "${SQL_FILES[@]}"; do
  [[ -f "$sql_path" ]] || continue
  db="$(basename "$sql_path" .sql)"

  exists="$(docker exec "$CONTAINER" psql -U "$DB_USER" -d postgres -t -A -c "SELECT 1 FROM pg_database WHERE datname = '$db';" | tr -d '[:space:]')"
  if [[ "$exists" != "1" ]]; then
    echo "Creating database '$db'..."
    docker exec "$CONTAINER" psql -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$db\" OWNER \"$DB_USER\";" >/dev/null
  fi

  docker exec "$CONTAINER" psql -U "$DB_USER" -d postgres -c \
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$db' AND pid <> pg_backend_pid();" >/dev/null

  echo "Restoring $db from database/sync/dumps/$db.sql ..."
  docker exec -i "$CONTAINER" psql -U "$DB_USER" -d "$db" -v ON_ERROR_STOP=1 < "$sql_path" >/dev/null
  echo "  Restored $db OK."
done

if [[ "$SKIP_ALEMBIC" != "1" && -x "$REPO_ROOT/apps/api/.venv/bin/alembic" ]]; then
  echo "Running Alembic upgrade head (central + tenants)..."
  (
    cd "$REPO_ROOT/apps/api"
    .venv/bin/alembic -c alembic.ini upgrade head
    for sql_path in "${SQL_FILES[@]}"; do
      db="$(basename "$sql_path" .sql)"
      if [[ "$db" != "$CENTRAL_DB" ]]; then
        .venv/bin/alembic -c alembic.tenant.ini -x "database_name=$db" upgrade head
      fi
    done
  )
fi

echo "All done! Local PostgreSQL databases are synced. Restart the FastAPI backend."
