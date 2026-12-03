#!/usr/bin/env bash
# Restore an opened database backup into a NEW, empty Supabase project (never over production).
#   restore-db.sh <opened-backup-dir> <target-db-url>
#
# pg_dump writes ALTER DEFAULT PRIVILEGES at the END of schema.sql, so a plain restore would
# create every table and function under a fresh project's permissive defaults (ALL to anon and
# authenticated) and the dump's GRANTs would only add to them. Applying the dump's own
# default-privilege statements for "public" first makes the restored privileges identical to
# the source (checked by the restore test). Everything runs in one transaction.
set -euo pipefail
dir="$1"; url="$2"
pre="$(mktemp)"; trap 'rm -f "$pre"' EXIT
awk '
  /^ALTER DEFAULT PRIVILEGES/ { buf = ""; collecting = 1 }
  collecting { buf = buf $0 "\n"; if ($0 ~ /;[[:space:]]*$/) { collecting = 0; if (buf ~ /IN SCHEMA "?public"?[[:space:]]/) printf "%s", buf } }
' "$dir/schema.sql" > "$pre"
echo "default-privilege statements applied first: $(grep -c '^ALTER DEFAULT PRIVILEGES' "$pre" || true)"
psql --single-transaction --variable ON_ERROR_STOP=1 --quiet \
  --file "$dir/roles.sql" --file "$pre" --file "$dir/schema.sql" \
  --command 'SET session_replication_role = replica' \
  --file "$dir/data.sql" --dbname "$url"
