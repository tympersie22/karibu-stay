#!/bin/sh
set -eu

: "${DATABASE_URL:?DATABASE_URL must reference the Railway Postgres service}"

upload_enabled="${UPLOAD_ENABLED:-true}"
verify_restore="${VERIFY_RESTORE:-true}"
minimum_migrations="${MINIMUM_MIGRATIONS:-11}"

if [ "$upload_enabled" = "true" ]; then
  : "${BACKUP_BUCKET:?BACKUP_BUCKET is required}"
  : "${BACKUP_ENDPOINT:?BACKUP_ENDPOINT is required}"
  : "${AWS_ACCESS_KEY_ID:?AWS_ACCESS_KEY_ID is required}"
  : "${AWS_SECRET_ACCESS_KEY:?AWS_SECRET_ACCESS_KEY is required}"
fi

stamp="$(date -u +%Y%m%d-%H%M%S)"
file="/tmp/karibu-${APP_ENV:-unknown}-${stamp}.dump"
restore_dir="/tmp/karibu-restore-${stamp}"
restore_socket="/tmp/karibu-socket-${stamp}"
restore_port="${RESTORE_PORT:-55432}"
restore_started="false"

cleanup() {
  status=$?
  trap - EXIT INT TERM
  if [ "$restore_started" = "true" ]; then
    su-exec postgres pg_ctl -D "$restore_dir" -m immediate -w stop >/dev/null 2>&1 || true
  fi
  rm -f "$file"
  rm -rf "$restore_dir" "$restore_socket"
  exit "$status"
}
trap cleanup EXIT INT TERM

pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl --file="$file"
pg_restore --list "$file" >/dev/null

if [ "$verify_restore" = "true" ]; then
  started_at="$(date +%s)"
  mkdir -p "$restore_dir" "$restore_socket"
  chown -R postgres:postgres "$restore_dir" "$restore_socket"
  su-exec postgres initdb \
    --pgdata="$restore_dir" \
    --auth=trust \
    --no-locale \
    --encoding=UTF8 >/dev/null
  su-exec postgres pg_ctl \
    -D "$restore_dir" \
    -o "-c listen_addresses='' -c unix_socket_directories='$restore_socket' -p $restore_port" \
    -w start >/dev/null
  restore_started="true"

  createdb --host="$restore_socket" --port="$restore_port" --username=postgres karibu_restore
  pg_restore \
    --host="$restore_socket" \
    --port="$restore_port" \
    --username=postgres \
    --dbname=karibu_restore \
    --no-owner \
    --no-acl \
    --exit-on-error \
    --single-transaction \
    "$file"

  migration_count="$(psql \
    --host="$restore_socket" \
    --port="$restore_port" \
    --username=postgres \
    --dbname=karibu_restore \
    --tuples-only \
    --no-align \
    --set=ON_ERROR_STOP=1 \
    --command='SELECT count(*) FROM schema_migrations')"
  if [ "$migration_count" -lt "$minimum_migrations" ]; then
    echo "Restore verification failed: expected at least $minimum_migrations migrations, found $migration_count" >&2
    exit 1
  fi

  missing_tables="$(psql \
    --host="$restore_socket" \
    --port="$restore_port" \
    --username=postgres \
    --dbname=karibu_restore \
    --tuples-only \
    --no-align \
    --set=ON_ERROR_STOP=1 \
    --command="SELECT coalesce(string_agg(name, ',' ORDER BY name), '')
      FROM unnest(ARRAY[
        'organizations','properties','staff_memberships','rooms','reservations',
        'folio_entries','audit_events','rate_plans','maintenance_tickets',
        'commercial_documents','public_sites','channel_connections','channel_jobs',
        'channel_bookings','channel_webhook_receipts','setup_requests'
      ]) AS required(name)
      WHERE to_regclass(format('public.%I', name)) IS NULL")"
  if [ -n "$missing_tables" ]; then
    echo "Restore verification failed: missing required tables: $missing_tables" >&2
    exit 1
  fi

  restored_tables="$(psql \
    --host="$restore_socket" \
    --port="$restore_port" \
    --username=postgres \
    --dbname=karibu_restore \
    --tuples-only \
    --no-align \
    --set=ON_ERROR_STOP=1 \
    --command="SELECT count(*) FROM pg_tables WHERE schemaname='public'")"
  restored_in="$(($(date +%s) - started_at))"
  echo "Verified clean restore: $migration_count migrations and $restored_tables application tables in ${restored_in}s"
fi

if [ "$upload_enabled" = "true" ]; then
  aws s3 cp "$file" "s3://$BACKUP_BUCKET/$(basename "$file")" --endpoint-url "$BACKUP_ENDPOINT"
  echo "Uploaded encrypted-backend backup $(basename "$file")"
else
  echo "Upload disabled for restore verification run"
fi
