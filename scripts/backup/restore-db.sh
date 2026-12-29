#!/usr/bin/env bash
# Restore an opened database backup into a NEW, EMPTY Supabase database (never over production).
#   restore-db.sh <opened-backup-dir> <target-db-url>
# Optional environment:
#   SOURCE_DB_URL              the database the backup came from: the target must differ from it
#   RESTORE_TARGET_LOCAL_ONLY  "1": the target must be on this machine (127.0.0.1 / localhost)
#   RESTORE_TO_COMPARE         "1": leave the copy open, to compare it with its source (drills only)
#
# The restored database is CLOSED at the end, in the same transaction: nobody reaches it through the
# API until reconcile-deletions.sh has deleted again what readers deleted since the backup (owner,
# 2026-12-30, decision 13; runbook, section 5 E).
#
# Destination safety: the target must not be the source and must contain no tables in
# "public", so a restore can never overwrite a live database (it would hold our tables).
#
# A fresh Supabase project gives anon, authenticated and service_role ALL privileges on every
# table, sequence and function that postgres creates in "public". pg_dump records each
# object's privileges only as GRANTs on top of "owner only", so a plain load would keep those
# extra privileges and silently undo our revoke-then-grant layer (ADR-021). So, in the same
# transaction: switch those defaults off, create the objects with exactly the dumped GRANTs,
# and let the dump's own ALTER DEFAULT PRIVILEGES (at the end of schema.sql) set the final
# defaults. The restore tests check that the restored privileges equal the source's.
set -euo pipefail
dir="$1"; url="$2"

# host[:port] and user of a postgres URL, lower-cased (never printed).
host_of() { printf '%s' "$1" | sed -nE 's|^[a-z]+://[^@]*@([^/?]+).*|\1|p' | tr 'A-Z' 'a-z'; }
user_of() { printf '%s' "$1" | sed -nE 's|^[a-z]+://([^:/@]+)[:@].*|\1|p' | tr 'A-Z' 'a-z'; }
target_host=$(host_of "$url"); target_user=$(user_of "$url")
[[ -n "$target_host" ]] || { echo "::error::Restore refused: the target is not a postgres URL."; exit 1; }

if [[ "${RESTORE_TARGET_LOCAL_ONLY:-}" == 1 ]] && ! [[ "$target_host" =~ ^(127\.0\.0\.1|localhost)(:[0-9]+)?$ ]]; then
  echo "::error::Restore refused: this restore may only target a database on this machine."
  exit 1
fi
if [[ -n "${SOURCE_DB_URL:-}" ]]; then
  if [[ "$(host_of "$SOURCE_DB_URL")|$(user_of "$SOURCE_DB_URL")" == "$target_host|$target_user" ]]; then
    echo "::error::Restore refused: the target is the source database."
    exit 1
  fi
  # Supabase pooler users are postgres.<project-ref>: never restore into the source project.
  src_ref=$(user_of "$SOURCE_DB_URL" | sed -nE 's|^postgres\.([a-z0-9]+)$|\1|p')
  if [[ -n "$src_ref" && ( "$target_user" == *"$src_ref"* || "$target_host" == *"$src_ref"* ) ]]; then
    echo "::error::Restore refused: the target belongs to the source project."
    exit 1
  fi
fi
tables=$(psql "$url" -v ON_ERROR_STOP=1 -At -c \
  "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','p')")
if [[ "$tables" != 0 ]]; then
  echo "::error::Restore refused: the target is not empty ($tables tables in public)."
  exit 1
fi

# Backups made before 2026-12-03 have no storage-policies.sql: recreate those policies from
# supabase/migrations/20261202120600_storage.sql after the restore (runbook section 6).
policies=(); if [[ -f "$dir/storage-policies.sql" ]]; then policies=(--file "$dir/storage-policies.sql")
else echo "::warning::This backup has no storage-policies.sql; recreate the storage policies (runbook)."; fi

closing=()
if [[ "${RESTORE_TO_COMPARE:-}" != 1 ]]; then
  closing=(--command "do \$\$ begin if to_regprocedure('private.recovery_close()') is not null then perform private.recovery_close(); end if; end \$\$")
fi

psql --single-transaction --variable ON_ERROR_STOP=1 --quiet \
  --file "$dir/roles.sql" \
  --command 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role' \
  --command 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role' \
  --command 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role' \
  --file "$dir/schema.sql" \
  --command 'SET session_replication_role = replica' \
  --file "$dir/data.sql" --command 'SET session_replication_role = origin' "${policies[@]}" "${closing[@]}" --dbname "$url"
if [[ "${RESTORE_TO_COMPARE:-}" == 1 ]]; then echo "restored into the target database, to compare it"
else echo "restored into the target database. It is closed: next, reconcile-deletions.sh (runbook, section 5 E)"; fi
