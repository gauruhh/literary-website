#!/usr/bin/env bash
# Compare the structure in a backup with a dump of the copy restored from it. The copy is closed, so
# exactly one thing may differ: who may use the schema "public" (visitors, readers and PUBLIC may not).
# That this was right before the closing is part of the catalogue comparison (drill-catalog.sql).
#   compare-schema.sh <schema.sql of the backup> <schema.sql of the closed copy>
# Prints a count, never a name or definition.
set -euo pipefail
others=$(diff "$1" "$2" | grep '^[<>]' \
  | grep -vE '^[<>] (GRANT|REVOKE) (USAGE|ALL) ON SCHEMA "public" (TO|FROM) ("anon"|"authenticated"|PUBLIC);$|^[<>] *$' \
  | wc -l || true)
if [[ "$others" == 0 ]]; then echo "schema dump: identical, apart from the closing"
else echo "schema dump: DIFFERENT ($others lines; not printed)"; exit 1; fi
