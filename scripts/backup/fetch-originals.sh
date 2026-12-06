#!/usr/bin/env bash
# Copy every stored media file byte-for-byte through Supabase's S3-compatible endpoint: the
# originals (media-private/originals/) and everything derived from them (media-private/derived/:
# image widths, PDF copies, and the page and style files of imported HTML manga, which are
# converted in the browser and cannot be rebuilt on the server). Then check each file against
# the SHA-256 recorded in public.media. The list also records each file's MIME type, which a
# restore must set again (Storage access compares it with the media row).
#   fetch-originals.sh <db-url> <output-dir>
# Needs S3_ENDPOINT, S3_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY in the environment.
set -euo pipefail
umask 077
url="$1"; out="$2"
mkdir -p "$out/originals" "$out/derived"
for prefix in originals derived; do
  aws s3 sync "s3://media-private/$prefix/" "$out/$prefix/" \
    --endpoint-url "$S3_ENDPOINT" --region "$S3_REGION" --only-show-errors
done
psql "$url" -v ON_ERROR_STOP=1 -At -F ' ' \
  -c "select sha256, private_path, mime from public.media
      where private_path like 'originals/%' or private_path like 'derived/%' order by 2" \
  > "$out/expected-originals.txt"
"$(dirname "$0")/check-originals.sh" "$out"
