#!/usr/bin/env sh
set -eu

: "${DATABASE_URL:?DATABASE_URL must be set}"
: "${BACKUP_S3_URI:?BACKUP_S3_URI must be set}"

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="/tmp/inema-bakery-${timestamp}.dump"
trap 'rm -f "$file"' EXIT

pg_dump --format=custom --no-owner --file="$file" "$DATABASE_URL"
aws s3 cp "$file" "${BACKUP_S3_URI%/}/inema-bakery-${timestamp}.dump"
