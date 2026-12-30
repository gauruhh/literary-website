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
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
export PSQLRC="$here/psqlrc-quiet"
# The rights go in any case, also in a backup that knows nothing of closing; the function, by its name
# whatever its arguments are, writes down that this is a restored copy.
sql="do \$\$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'recovery_close') then
    perform private.recovery_close();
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
# Closed as the old database, or by hand: such a copy would open without a list.
if [[ "$state" == closed ]]; then
  state=$(q "select case when closed_at is not null and closed_as = 'restored' then 'closed' else 'unmarked' end from private.site_settings" "$2")
fi
case "$state" in
  closed) echo "the restored database is closed: next, reconcile-deletions.sh (runbook, section 5 E)" ;;
  older) echo "::warning::The restored database is closed, but its backup is from before migration 32: it cannot take a list yet. Apply the missing migrations while it is closed, then run close-restored.sh close (runbook, section 5 E)." ;;
  unmarked) echo "::error::Nobody gets in, but this database is not marked as a restored copy: run close-restored.sh close."; exit 1 ;;
  *) echo "::error::The restored database is OPEN although it must be closed. Do not point the site at it."; exit 1 ;;
esac
