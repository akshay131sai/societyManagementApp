#!/usr/bin/env bash
set -euo pipefail

CONTAINER="${CONTAINER:-nestflow-postgres}"
DB_USER="${DB_USER:-nestflow}"
CENTRAL_DB="${CENTRAL_DB:-nestflow_platform}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DUMP_DIR="$SCRIPT_DIR/dumps"
mkdir -p "$DUMP_DIR"

if [[ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null || true)" != "true" ]]; then
  echo "ERROR: Container '$CONTAINER' is not running. Start Docker Compose first." >&2
  exit 1
fi

rm -f "$DUMP_DIR"/*.sql

mapfile -t DATABASES < <(docker exec "$CONTAINER" psql -U "$DB_USER" -d "$CENTRAL_DB" -t -A -c \
  "SELECT datname FROM pg_database WHERE datistemplate = false AND (datname = '$CENTRAL_DB' OR datname LIKE 'nestflow_society_%') ORDER BY CASE WHEN datname = '$CENTRAL_DB' THEN 0 ELSE 1 END, datname;")

if [[ ${#DATABASES[@]} -eq 0 ]]; then
  echo "ERROR: No NestFlow databases found in '$CONTAINER'." >&2
  exit 1
fi

echo "{" > "$DUMP_DIR/manifest.json"
echo "  \"exported_at\": \"$(date -u +"%Y-%m-%dT%H:%M:%SZ")\"," >> "$DUMP_DIR/manifest.json"
echo "  \"central_db\": \"$CENTRAL_DB\"," >> "$DUMP_DIR/manifest.json"
echo "  \"databases\": [" >> "$DUMP_DIR/manifest.json"

for i in "${!DATABASES[@]}"; do
  db="${DATABASES[$i]}"
  out="$DUMP_DIR/$db.sql"
  echo "Exporting $db -> database/sync/dumps/$db.sql ..."

  exclude_arg="--exclude-table-data=public.push_tokens"
  is_central="false"
  if [[ "$db" == "$CENTRAL_DB" ]]; then
    exclude_arg="--exclude-table-data=public.refresh_tokens"
    is_central="true"
  fi

  docker exec "$CONTAINER" pg_dump \
    -U "$DB_USER" -d "$db" \
    --clean --if-exists --no-owner --no-privileges \
    --encoding=UTF8 "$exclude_arg" > "$out"

  ver="$(docker exec "$CONTAINER" psql -U "$DB_USER" -d "$db" -t -A -c "SELECT version_num FROM alembic_version LIMIT 1;" 2>/dev/null | tr -d '[:space:]' || true)"
  bytes="$(wc -c < "$out" | tr -d '[:space:]')"
  comma=","
  if [[ $i -eq $((${#DATABASES[@]} - 1)) ]]; then comma=""; fi

  cat >> "$DUMP_DIR/manifest.json" <<EOF
    { "name": "$db", "file": "$db.sql", "is_central": $is_central, "alembic_version": "$ver", "bytes": $bytes }$comma
EOF
done

echo "  ]" >> "$DUMP_DIR/manifest.json"
echo "}" >> "$DUMP_DIR/manifest.json"

echo "Done! Exported ${#DATABASES[@]} database(s) to database/sync/dumps/."
