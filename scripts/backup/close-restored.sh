#!/usr/bin/env bash
# A restored database is closed from its first moment and stays closed until the list of deletions was
# applied (docs/runbooks/backup-restore.md, section 5 E). One place for the closing and for the proof.
#   close-restored.sh sql           prints the statement; restore-db.sh runs it in its own transaction
#   close-restored.sh check <url>   says what is true; fails unless nobody gets in
#   close-restored.sh close <url>   both
# What counts is that nobody gets in, not that a function was called. Three answers:
#   closed      closed as a restored copy: next, reconcile-deletions.sh
#   closed, older   nobody gets in, but the backup is from before migration 32 and cannot take a list yet:
#               apply the missing migrations while it is closed, then "close" once more
#   OPEN        an error, always (exit 1)
# It also fails when nobody gets in but something else is missing: not marked as a restored copy, the switch
# for periods on, or nobody knows who could use the schema before.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
export PSQLRC="$here/psqlrc-quiet"
# The rights go in any case, also in a backup that knows nothing of closing; the function, by its name
# whatever its arguments are, writes down that this is a restored copy. A backup from before migration 32
# has no place for who had them, so that is written down here and migration 32 takes it over; if nobody
# has them any more, nothing is written: who had them is then unknown (third independent review, R2).
sql="do \$\$
declare v_roles text[] := array(select r from unnest(array['public', 'anon', 'authenticated']) r
  where case r when 'public' then exists (select 1 from pg_catalog.pg_namespace n, pg_catalog.aclexplode(coalesce(n.nspacl, pg_catalog.acldefault('n', n.nspowner))) a
                                          where n.nspname = 'public' and a.grantee = 0 and a.privilege_type = 'USAGE')
             else exists (select 1 from pg_catalog.pg_namespace n, pg_catalog.aclexplode(n.nspacl) a
                          where n.nspname = 'public' and a.grantee = r::regrole and a.privilege_type = 'USAGE') end);
begin
  if v_roles <> '{}' and to_regclass('private.closed_usage_note') is null and to_regnamespace('private') is not null
    and not exists (select 1 from information_schema.columns where table_schema = 'private' and table_name = 'site_settings' and column_name = 'closed_usage') then
    create table private.closed_usage_note (roles text[] not null);
    alter table private.closed_usage_note enable row level security;
    revoke all on private.closed_usage_note from public, anon, authenticated;
    insert into private.closed_usage_note values (v_roles);
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'recovery_close') then
    perform private.recovery_close();
  end if;
  -- No period ends in a copy, from its first moment: before migration 32 the function above leaves the switch
  -- as it was in the backup (fourth independent review, 1 January 2027).
  if exists (select 1 from information_schema.columns where table_schema = 'private' and table_name = 'site_settings' and column_name = 'retention_enabled') then
    update private.site_settings set retention_enabled = false where retention_enabled;
  end if;
  revoke usage on schema public from public, anon, authenticated;
end \$\$"
case "${1:-}" in
  sql) printf '%s\n' "$sql"; exit 0 ;;
  close) psql "$2" -v ON_ERROR_STOP=1 -q -c "$sql" ;;
  check) ;;
  *) echo "::error::Use: close-restored.sh sql | check <url> | close <url>"; exit 1 ;;
esac
q() { psql "$2" -v ON_ERROR_STOP=1 -At -c "$1"; }
state=$(q "select case
  when has_schema_privilege('anon', 'public', 'usage') or has_schema_privilege('authenticated', 'public', 'usage') then 'open'
  when to_regprocedure('private.recovery_reapply(jsonb,boolean)') is null then 'older' else 'closed' end" "$2")
# Older, but nothing may end in it either.
if [[ "$state" == older && "$(q "select exists (select 1 from information_schema.columns where table_schema = 'private' and table_name = 'site_settings' and column_name = 'retention_enabled')" "$2")" == t ]]; then
  state=$(q "select case when bool_or(retention_enabled) then 'switched' else 'older' end from private.site_settings" "$2")
fi
# Closed as the old database, or by hand: such a copy would open without a list.
if [[ "$state" == closed ]]; then
  state=$(q "select case when closed_at is null or closed_as is distinct from 'restored' then 'unmarked'
    when retention_enabled then 'switched' when closed_usage is null then 'unknown' else 'closed' end from private.site_settings" "$2")
fi
case "$state" in
  closed) echo "the restored database is closed: next, reconcile-deletions.sh (runbook, section 5 E)" ;;
  older) echo "::warning::The restored database is closed, but its backup is from before migration 32: it cannot take a list yet. Apply the missing migrations while it is closed, then run close-restored.sh close (runbook, section 5 E)." ;;
  unmarked) echo "::error::Nobody gets in, but this database is not marked as a restored copy: run close-restored.sh close."; exit 1 ;;
  switched) echo "::error::Nobody gets in, but the switch for periods is on in this copy: run close-restored.sh close."; exit 1 ;;
  unknown) echo "::error::Nobody gets in, but nobody wrote down who could use the schema \"public\" before, and that is not guessed. Look it up and say it: select private.recovery_usage(array[...]); (runbook, section 5 E)."; exit 1 ;;
  *) echo "::error::The restored database is OPEN although it must be closed. Do not point the site at it."; exit 1 ;;
esac
