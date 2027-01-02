#!/usr/bin/env bash
# After a restore: delete again what readers had deleted since that backup, close again what the author
# had closed, and only then open the restored database (docs/runbooks/backup-restore.md, section 5 E).
# Safe to repeat.
#   reconcile-deletions.sh <opened-deletion-list-dir> <restored-db-url> [--source-lost]
#
# The list also puts back what else has changed since the backup: decisions, hidden comments,
# accepted Terms, withdrawn, protected and deleted works, access to protected works, reply emails, and
# announced policies that were withdrawn. It ends no retention period: those begin again only when the
# author switches them on.
# --source-lost: the old database no longer exists. What happened after its newest list is unknown, so
# reply emails are off for everybody until each reader switches them on. This is said once, here, and
# holds for applying and for opening, whatever the list says about itself. Without it only the last
# list of a database that still exists is accepted.
#
# Everything is decided by the database itself, on the very text that is applied: the file is read
# once. A list of another project, older than the backup, damaged, of an earlier version, or not
# applied in full changes nothing, and the database stays closed. A database that is not closed as a
# restored copy is refused, so this can never run against the live site by mistake.
# Prints only how many of each kind had come back.
#
# policies.json beside deletions.json (deletion-list.sh writes both): the words of versions that were
# published after the backup. Only those that are exactly the published ones are put back.
set -euo pipefail
umask 077
here="$(cd "$(dirname "$0")" && pwd)"
export PSQLRC="$here/psqlrc-quiet"
list="$1/deletions.json"; url="$2"; lost="${3:-}"
[[ -z "$lost" || "$lost" == --source-lost ]] || { echo "::error::Unknown option: $lost"; exit 1; }
[[ -s "$list" ]] || { echo "::error::No deletions.json in $1"; exit 1; }
is_lost=false; [[ -z "$lost" ]] || is_lost=true
q() { psql "$url" -v ON_ERROR_STOP=1 -At -c "$1"; }

[[ "$(q "select to_regprocedure('private.recovery_reapply(jsonb,boolean)') is not null")" == t ]] || {
  echo "::error::This backup is from before migration 32. Apply the missing migrations while it is closed, then: close-restored.sh close (runbook, section 5 E)."; exit 1; }
"$here/close-restored.sh" check "$url" > /dev/null || {
  "$here/close-restored.sh" check "$url" || true
  echo "::error::Refused: this database is not closed as a restored copy, or something is missing there. Only such a one is reconciled."; exit 1; }

# The text travels on standard input, never on a command line, and as base64, so nothing in it can be
# taken for SQL. One statement: a list that cannot be applied in full changes nothing.
data=$(base64 < "$list" | tr -d '\r\n')
send() { printf "%s convert_from(decode('%s', 'base64'), 'utf8')::jsonb%s\n" "$1" "${3:-$data}" "$2" | psql "$url" -v ON_ERROR_STOP=1 -At -q; }
fault=$(send "select coalesce(private.list_fault(" "), '')") || fault="This is not a list of deletions."
[[ -z "$fault" ]] || { echo "::error::$fault"; exit 1; }
if [[ "$is_lost" == false && "$(send "select" " ->> 'final'")" != true ]]; then
  echo "::error::This is not the last list of the old database. If that one still exists, close it and write its last list (CLOSE_THE_SOURCE=1 deletion-list.sh). If it is lost, use the newest copy and say so: --source-lost"
  exit 1
fi
# psqlrc-quiet hides what PostgreSQL says about an error, because that may quote data. The refusals of
# recovery_reapply() itself never do, and the reason is needed here.
apply() {
  back=$({ printf "select private.recovery_reapply(convert_from(decode('%s', 'base64'), 'utf8')::jsonb, %s);
" "$data" "$is_lost"
  cat <<'SQL'
\if :ERROR
select :'LAST_ERROR_SQLSTATE' in ('22023', '55000') as known \gset
\if :known
\echo :LAST_ERROR_MESSAGE
\endif
\endif
SQL
} | psql "$url" -At -q) || back=""
  [[ "$back" == {* ]] || {
    echo "::error::The list was not applied. The database stays closed. ${back:-The reason is hidden here, because it could quote data.}"; exit 1; }
  echo "had come back or changed, and are put right: $back"
}
said() { sed -nE "s/.*\"$1\": ([0-9]+).*/\1/p" <<< "$back"; }
apply
withdrawn=$(said policies_withdrawn)
if [[ "$(said policies_missing)" != 0 && -s "$1/policies.json" ]]; then
  put=$(send "select private.policies_put_back(" ")" "$(base64 < "$1/policies.json" | tr -d '\r\n')") || {
    echo "::error::policies.json cannot be read. The database stays closed."; exit 1; }
  echo "versions of the policies put back, word for word: $put"
  # Once more: who had accepted such a version of the Terms is on the list.
  [[ "$put" == 0 ]] || apply
fi
echo "the list was written at: $(send "select" " ->> 'made_at'")"
[[ "$is_lost" == false ]] || echo "What happened after that moment is unknown; the runbook (section 5 E) says what to check by hand."
if [[ "$(said policies_missing)" != 0 ]]; then
  # Without it readers would see an older text, or not be asked about the one that applies.
  echo "::error::$(q "select private.policies_fault()") The database stays closed. Then run this once more (runbook, section 5 E)."; exit 1
fi
if [[ "$withdrawn" != 0 ]]; then
  echo "$withdrawn announced version(s) of the policies had been withdrawn or replaced since the backup: gone again, with their notices."
fi
echo "::warning::No period ends in this copy: the switch is off$(grep -q '"deleting_was_on": true' <<< "$back" && echo ' (it was on in the old database)'). Before you switch it on, look at what the backup may not know: $(said held) account(s) or request(s) are kept back (runbook, section 5 E)."
if [[ "$(said works_older)" != 0 ]]; then
  echo "::warning::$(said works_older) public work(s) were published again after the backup: their older text is back. Look at them in the Studio."
fi
[[ "$(q "select coalesce(sum(left_over), 0) from private.recovery_left()")" == 0 ]] || {
  echo "::error::Something on the list is still there. The database stays closed."; exit 1; }
q "select private.recovery_open($is_lost)" > /dev/null
echo "nothing on the list is left; the restored database is open"
