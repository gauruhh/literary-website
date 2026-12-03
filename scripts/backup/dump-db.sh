#!/usr/bin/env bash
# Logical dump in Supabase's documented restore format (roles, schema, data).
#   dump-db.sh <db-url> <output-dir>      (SUPABASE_CLI pins the CLI version)
set -euo pipefail
umask 077
url="$1"; out="$2"; cli="${SUPABASE_CLI:-supabase@3.5.0}"
mkdir -p "$out"
npx -y "$cli" db dump --db-url "$url" --role-only -f "$out/roles.sql"
npx -y "$cli" db dump --db-url "$url" -f "$out/schema.sql"
npx -y "$cli" db dump --db-url "$url" --data-only --use-copy -f "$out/data.sql"
for f in roles schema data; do [[ -s "$out/$f.sql" || "$f" == roles ]] || { echo "::error::$f.sql is empty"; exit 1; }; done
