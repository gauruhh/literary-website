#!/usr/bin/env bash
# After a restore: delete again what readers had deleted since that backup, and only then open the
# restored database (docs/runbooks/backup-restore.md, section 5 E). Safe to repeat.
#   reconcile-deletions.sh <opened-deletion-list-dir> <restored-db-url>
#
# The database must be closed (restore-db.sh leaves it closed): a database that is in use is
# refused, so this can never run against the live site by mistake. If the list is older than the
# restored data, damaged, or not applied in full, nothing is changed and it stays closed.
# Prints only how many of each kind had come back.
set -euo pipefail
umask 077
here="$(cd "$(dirname "$0")" && pwd)"
export PSQLRC="$here/psqlrc-quiet"
list="$1/deletions.json"; url="$2"
[[ -s "$list" ]] || { echo "::error::No deletions.json in $1"; exit 1; }
q() { psql "$url" -v ON_ERROR_STOP=1 -At -c "$1"; }

[[ "$(q "select to_regprocedure('private.recovery_reapply(jsonb)') is not null")" == t ]] || {
  echo "::error::This backup is from before migration 29: apply the missing migrations first (runbook, section 5 E)."; exit 1; }
[[ "$(q "select closed_at is not null from private.site_settings")" == t ]] || {
  echo "::error::Refused: this database is open. Only a restored, closed database is reconciled."; exit 1; }

# One statement, so a list that cannot be applied in full changes nothing. The list travels on
# standard input, never on a command line; its text holds no quotation mark of SQL.
if grep -q "'" "$list"; then echo "::error::This is not a list of deletions."; exit 1; fi
back=$( { printf "select private.recovery_reapply('"; tr -d '\r\n' < "$list"; printf "'::jsonb);\n"; } |
  psql "$url" -v ON_ERROR_STOP=1 -At -q ) || {
  echo "::error::The list was not applied. The database stays closed. Is it the newest list?"; exit 1; }
echo "had come back and are deleted again: $back"
[[ "$(q "select coalesce(sum(left_over), 0) from private.recovery_left()")" == 0 ]] || {
  echo "::error::Something on the list is still there. The database stays closed."; exit 1; }
q "select private.recovery_open()" > /dev/null
echo "nothing on the list is left; the restored database is open"
