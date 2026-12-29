#!/usr/bin/env bash
# The list of what readers have deleted (owner, 2026-12-30, decision 13): only kinds, random
# numbers and times, and the coded marks of addresses that may not register. It goes into a sealed
# file of its own every night, so the newest list can be used after an older backup is restored.
#   deletion-list.sh <db-url> <output-dir>       reads only; writes nothing before migration 29
set -euo pipefail
umask 077
url="$1"; out="$2"
have=$(psql "$url" -v ON_ERROR_STOP=1 -At -c "select to_regprocedure('private.deletion_list()') is not null")
if [[ "$have" != t ]]; then echo "no list of deletions in this database yet"; exit 0; fi
mkdir -p "$out"
psql "$url" -v ON_ERROR_STOP=1 -At -o "$out/deletions.json" -c "select private.deletion_list()"
grep -q '"format": "gauruh-deletions"' "$out/deletions.json" || { echo "::error::the list of deletions is not complete"; exit 1; }
echo "list of deletions written"
