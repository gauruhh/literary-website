#!/usr/bin/env bash
# Restore an opened database backup into a NEW, empty Supabase project (never over production).
#   restore-db.sh <opened-backup-dir> <target-db-url>
#
# A fresh Supabase project gives anon, authenticated and service_role ALL privileges on every
# table, sequence and function that postgres creates in "public". pg_dump records each
# object's privileges only as GRANTs on top of "owner only", so a plain load would keep those
# extra privileges and silently undo our revoke-then-grant layer (ADR-021). So, in the same
# transaction: switch those defaults off, create the objects with exactly the dumped GRANTs,
# and let the dump's own ALTER DEFAULT PRIVILEGES (at the end of schema.sql) set the final
# defaults. The restore test checks that the restored privileges equal the source's.
set -euo pipefail
dir="$1"; url="$2"
psql --single-transaction --variable ON_ERROR_STOP=1 --quiet \
  --file "$dir/roles.sql" \
  --command 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role' \
  --command 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role' \
  --command 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role' \
  --file "$dir/schema.sql" \
  --command 'SET session_replication_role = replica' \
  --file "$dir/data.sql" --dbname "$url"
echo "restored into the target database"
