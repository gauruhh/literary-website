#!/usr/bin/env bash
# Logical dump in Supabase's documented restore format (roles, schema, data), plus the
# storage policies, which that format leaves out.
#   dump-db.sh <db-url> <output-dir>      (SUPABASE_CLI pins the CLI version)
set -euo pipefail
umask 077
url="$1"; out="$2"; cli="${SUPABASE_CLI:-supabase@3.5.0}"

# Platform tables the postgres role may not write, for features this project does not use
# (vector buckets, Vault). They are left out of the data dump so a restore can succeed, but
# only while they are empty: a backup must never silently drop data.
platform_only="storage.buckets_vectors,storage.vector_indexes,vault.secrets"
# One secret is expected (migration 28): the key that makes a mark from an email address. It is never
# in a backup, or a backup alone would be enough to try addresses against the marks; the owner keeps
# it apart (docs/runbooks/regular-jobs.md). Any other secret stops the backup, as before.
for t in ${platform_only//,/ }; do
  but=""; [[ "$t" == vault.secrets ]] && but="where name is distinct from 'email_mark_key'"
  rows=$(psql "$url" -v ON_ERROR_STOP=1 -At -c "select count(*) from $t $but")
  [[ "$rows" == 0 ]] || { echo "::error::$t has $rows row(s); it cannot be left out of the backup"; exit 1; }
done

# Phase 6 (migration 15, amendment A4): the analytics salts and the day's visitor identifiers are
# short-lived by design (deleted after 2 days) and are never backed up, so a retained backup can
# never hold them. Their tables (structure) are in schema.sql; their rows are left out.
analytics_short_lived="private.analytics_salts,private.analytics_visitors,private.analytics_visitor_works"

# The list of deletions (migration 29) has a sealed file of its own (deletion-list.sh): after a
# restore the newest list counts, never the one of the backup.
separate="private.deletion_records"

mkdir -p "$out"
# --remote=<url> replaces the deprecated --db-url, whose warning printed the project reference
# into public logs (OI-35). check-db-url.sh also masks the reference.
npx -y "$cli" db dump --remote="$url" --role-only -f "$out/roles.sql"
npx -y "$cli" db dump --remote="$url" -f "$out/schema.sql"
npx -y "$cli" db dump --remote="$url" --data-only --use-copy -x "$platform_only,$analytics_short_lived,$separate" -f "$out/data.sql"
if grep -Eq '^COPY "?private"?\."?analytics_(salts|visitors|visitor_works)"? ' "$out/data.sql"; then
  echo "::error::the dump contains analytics salts or visitor identifiers"; exit 1
fi
if grep -Eq '^COPY ("?vault"?\."?secrets"?|"?private"?\."?deletion_records"?) ' "$out/data.sql"; then
  echo "::error::the dump contains the list of deletions or a secret"; exit 1
fi
# `supabase db dump` leaves out the platform-managed storage schema, including the policies
# our migrations create on storage.objects. Save them as SQL (names fully qualified: empty
# search_path), so a restore recreates them. Read-only query.
psql "$url" -v ON_ERROR_STOP=1 -At -q -o "$out/storage-policies.sql" <<'SQL'
set search_path = '';
select '-- storage policies (' || count(*) || ')' from pg_catalog.pg_policies where schemaname = 'storage';
select format('create policy %I on %I.%I as %s for %s to %s%s%s;',
         policyname, schemaname, tablename, permissive, cmd,
         array_to_string(array(select quote_ident(r) from unnest(roles) r), ', '),
         case when qual is not null then ' using (' || qual || ')' else '' end,
         case when with_check is not null then ' with check (' || with_check || ')' else '' end)
from pg_catalog.pg_policies where schemaname = 'storage' order by tablename, policyname;
SQL
for f in schema data storage-policies; do [[ -s "$out/$f.sql" ]] || { echo "::error::$f.sql is empty"; exit 1; }; done
echo "storage policies saved: $(grep -c '^create policy ' "$out/storage-policies.sql" || true)"
