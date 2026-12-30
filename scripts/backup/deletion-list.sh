#!/usr/bin/env bash
# The list of what has to hold after a restore (owner, 2026-12-30, decision 13 and final corrections,
# section 4): what readers deleted, who switched reply emails off, accepted Terms, decisions, hidden
# comments, access to protected works, and the coded marks of addresses that may not register. Only
# kinds, random numbers, times and codes: no name, address or text. It goes into a sealed file of its
# own, so the newest list can be used after an older backup is restored.
#   deletion-list.sh <db-url> <output-dir>       reads only; writes nothing before migration 29
#   CLOSE_THE_SOURCE=1 deletion-list.sh …        the old database's LAST list: closes that database
#     first, so that nothing changes after it. Nobody can use the website from then on; to open it
#     again without a move: select private.recovery_open();
set -euo pipefail
umask 077
url="$1"; out="$2"
have=$(psql "$url" -v ON_ERROR_STOP=1 -At -c "select to_regprocedure('private.deletion_list()') is not null")
if [[ "$have" != t ]]; then echo "no list of deletions in this database yet"; exit 0; fi
if [[ "${CLOSE_THE_SOURCE:-}" == 1 ]]; then
  psql "$url" -v ON_ERROR_STOP=1 -At -q -c "select private.recovery_close('source')" > /dev/null
  echo "the old database is closed"
fi
mkdir -p "$out"
psql "$url" -v ON_ERROR_STOP=1 -At -o "$out/deletions.json" -c "select private.deletion_list()"
grep -q '"format": "gauruh-deletions"' "$out/deletions.json" || { echo "::error::the list of deletions is not complete"; exit 1; }
echo "list of deletions written"
