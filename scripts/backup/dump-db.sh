#!/usr/bin/env bash
# Logical dump in Supabase's documented restore format (roles, schema, data).
#   dump-db.sh <db-url> <output-dir>      (SUPABASE_CLI pins the CLI version)
set -euo pipefail
umask 077
url="$1"; out="$2"; cli="${SUPABASE_CLI:-supabase@3.5.0}"

# Platform tables the postgres role may not write, for features this project does not use
# (vector buckets, Vault). They are left out of the data dump so a restore can succeed, but
# only while they are empty: a backup must never silently drop data.
platform_only="storage.buckets_vectors,storage.vector_indexes,vault.secrets"
for t in ${platform_only//,/ }; do
  rows=$(psql "$url" -v ON_ERROR_STOP=1 -At -c "select count(*) from $t")
  [[ "$rows" == 0 ]] || { echo "::error::$t has $rows row(s); it cannot be left out of the backup"; exit 1; }
done

mkdir -p "$out"
npx -y "$cli" db dump --db-url "$url" --role-only -f "$out/roles.sql"
npx -y "$cli" db dump --db-url "$url" -f "$out/schema.sql"
npx -y "$cli" db dump --db-url "$url" --data-only --use-copy -x "$platform_only" -f "$out/data.sql"
for f in schema data; do [[ -s "$out/$f.sql" ]] || { echo "::error::$f.sql is empty"; exit 1; }; done
