#!/bin/sh
set -eu

: "${DATABASE_URL:?DATABASE_URL must reference the Railway Postgres service}"
: "${BACKUP_BUCKET:?BACKUP_BUCKET is required}"
: "${BACKUP_ENDPOINT:?BACKUP_ENDPOINT is required}"
: "${AWS_ACCESS_KEY_ID:?AWS_ACCESS_KEY_ID is required}"
: "${AWS_SECRET_ACCESS_KEY:?AWS_SECRET_ACCESS_KEY is required}"

stamp="$(date -u +%Y%m%d-%H%M%S)"
file="/tmp/karibu-${APP_ENV:-unknown}-${stamp}.dump"
trap 'rm -f "$file"' EXIT
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl --file="$file"
pg_restore --list "$file" >/dev/null
aws s3 cp "$file" "s3://$BACKUP_BUCKET/$(basename "$file")" --endpoint-url "$BACKUP_ENDPOINT"
echo "Uploaded encrypted-backend backup $(basename "$file")"
