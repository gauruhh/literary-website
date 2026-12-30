#!/usr/bin/env bash
# A restored database stays closed until the list of deletions was applied (docs/runbooks/
# backup-restore.md, section 5 E). One place for the closing and for the proof that it is closed: until
# 2026-12-30 the scripts looked for the function under a signature that migration 31 had changed, and
# would have left the database open without a word.
#   close-restored.sh sql           prints the statement; restore-db.sh runs it in its own transaction
#   close-restored.sh check <url>   says what is true; fails if the database could be closed and is open
#   close-restored.sh close <url>   both
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
export PSQLRC="$here/psqlrc-quiet"
# By name, whatever its arguments are.
there="exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'recovery_close')"
sql="do \$\$ begin if $there then perform private.recovery_close(); end if; end \$\$"
case "${1:-}" in
  sql) printf '%s\n' "$sql"; exit 0 ;;
  close) psql "$2" -v ON_ERROR_STOP=1 -q -c "$sql" ;;
  check) ;;
  *) echo "::error::Use: close-restored.sh sql | check <url> | close <url>"; exit 1 ;;
esac
# What counts is that nobody gets in, not that a function was called.
state=$(psql "$2" -v ON_ERROR_STOP=1 -At -c "select case
  when not has_schema_privilege('anon', 'public', 'usage') and not has_schema_privilege('authenticated', 'public', 'usage') then 'closed'
  when $there then 'open' else 'old' end")
case "$state" in
  closed) echo "the restored database is closed: next, reconcile-deletions.sh (runbook, section 5 E)" ;;
  old) echo "::warning::This backup is from before migration 29, so the restored database is OPEN. Do not point the site at it: apply the missing migrations, then run close-restored.sh close (runbook, section 5 E)." ;;
  *) echo "::error::The restored database is OPEN although it should be closed. Do not point the site at it."; exit 1 ;;
esac
