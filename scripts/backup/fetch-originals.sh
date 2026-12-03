#!/usr/bin/env bash
# Copy every original upload (media-private/originals/) byte-for-byte through Supabase's
# S3-compatible endpoint, then check each one against the SHA-256 recorded in public.media.
#   fetch-originals.sh <db-url> <output-dir>
# Needs S3_ENDPOINT, S3_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY in the environment.
set -euo pipefail
umask 077
url="$1"; out="$2"
mkdir -p "$out/originals"
aws s3 sync "s3://media-private/originals/" "$out/originals/" \
  --endpoint-url "$S3_ENDPOINT" --region "$S3_REGION" --only-show-errors
psql "$url" -v ON_ERROR_STOP=1 -At -F ' ' \
  -c "select sha256, private_path from public.media where private_path like 'originals/%' order by 2" \
  > "$out/expected-originals.txt"
"$(dirname "$0")/check-originals.sh" "$out"
