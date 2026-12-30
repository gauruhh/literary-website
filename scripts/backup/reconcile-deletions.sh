#!/usr/bin/env bash
# After a restore: delete again what readers had deleted since that backup, and only then open the
# restored database (docs/runbooks/backup-restore.md, section 5 E). Safe to repeat.
#   reconcile-deletions.sh <opened-deletion-list-dir> <restored-db-url> [--source-lost]
#
# The list also puts back what else has changed since the backup: decisions, hidden comments,
# accepted Terms, access to protected works, reply emails that were switched off.
# --source-lost: the old database no longer exists, so its last list cannot be written any more.
# Then the newest copy of the list is used, and what happened after it is unknown: reply emails are
# off for everybody until each reader switches them on. Without it such a list is refused.
#
# The database must be closed (restore-db.sh leaves it closed): a database that is in use is
# refused, so this can never run against the live site by mistake. If the list is older than the
# restored data, damaged, or not applied in full, nothing is changed and it stays closed.
# Prints only how many of each kind had come back.
set -euo pipefail
umask 077
here="$(cd "$(dirname "$0")" && pwd)"
export PSQLRC="$here/psqlrc-quiet"
list="$1/deletions.json"; url="$2"; lost="${3:-}"
[[ -z "$lost" || "$lost" == --source-lost ]] || { echo "::error::Unknown option: $lost"; exit 1; }
[[ -s "$list" ]] || { echo "::error::No deletions.json in $1"; exit 1; }
q() { psql "$url" -v ON_ERROR_STOP=1 -At -c "$1"; }

[[ "$(q "select to_regprocedure('private.recovery_reapply(jsonb)') is not null")" == t ]] || {
  echo "::error::This backup is from before migration 29: apply the missing migrations first (runbook, section 5 E)."; exit 1; }
[[ "$(q "select closed_at is not null from private.site_settings")" == t ]] || {
  echo "::error::Refused: this database is open. Only a restored, closed database is reconciled."; exit 1; }

if ! grep -q '"final": true' "$list" && [[ -z "$lost" ]]; then
  echo "::error::This is not the last list of the old database. If that one still exists, close it and write its last list (CLOSE_THE_SOURCE=1 deletion-list.sh). If it is lost, use the newest copy and say so: --source-lost"
  exit 1
fi

# One statement, so a list that cannot be applied in full changes nothing. The list travels on
# standard input, never on a command line; its text holds no quotation mark of SQL.
if grep -q "'" "$list"; then echo "::error::This is not a list of deletions."; exit 1; fi
back=$( { printf "select private.recovery_reapply('"; tr -d '\r\n' < "$list"; printf "'::jsonb);\n"; } |
  psql "$url" -v ON_ERROR_STOP=1 -At -q ) || {
  echo "::error::The list was not applied. The database stays closed. Is it the newest list?"; exit 1; }
echo "had come back or changed, and are put right: $back"
echo "the list was written at: $(sed -nE 's/.*"made_at": "([^"]+)".*/\1/p' "$list")"
[[ -z "$lost" ]] || echo "What happened after that moment is unknown; the runbook (section 5 E) says what to check by hand."
[[ "$(q "select coalesce(sum(left_over), 0) from private.recovery_left()")" == 0 ]] || {
  echo "::error::Something on the list is still there. The database stays closed."; exit 1; }
q "select private.recovery_open(${lost:+true})" > /dev/null
echo "nothing on the list is left; the restored database is open"
