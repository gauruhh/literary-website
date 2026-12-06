#!/usr/bin/env bash
# Put an opened media backup back into Storage (docs/runbooks/backup-restore.md). Run after
# the database has been restored. Every file is checked against its recorded SHA-256 BEFORE
# anything is uploaded, then uploaded with the MIME type recorded in public.media: Storage
# access compares the object's type with the media row, so a wrong type would hide the file.
#   restore-media.sh <opened backup dir>
# Needs S3_ENDPOINT, S3_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY in the environment.
set -euo pipefail
dir="$1"
"$(dirname "$0")/check-originals.sh" "$dir"
count=0
while read -r _sha path mime; do
  [[ -n "$path" ]] || continue
  [[ "$path" =~ ^(originals|derived)/[0-9a-f-]{36}\.[a-z0-9]{2,5}$ ]] || { echo "::error::Unexpected path: $path"; exit 1; }
  aws s3 cp "$dir/$path" "s3://media-private/$path" --content-type "$mime" \
    --endpoint-url "$S3_ENDPOINT" --region "$S3_REGION" --only-show-errors
  count=$((count + 1))
done < "$dir/expected-originals.txt"
echo "media restored: $count files, each with its recorded type"
