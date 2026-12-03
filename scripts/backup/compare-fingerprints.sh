#!/usr/bin/env bash
# Compare two drill fingerprint files and print ONLY aggregate results: per category, the
# number of items and whether they match (no table hashes, data or definitions).
#   compare-fingerprints.sh <label> <expected-file> <actual-file>
set -euo pipefail
label="$1"; a="$2"; b="$3"; bad=0
# Data files have "schema.table|rows|hash" lines: group them as one "tables" category.
category() { awk -F'|' '{ c=$1; if (c ~ /^[a-z_]+\.[a-z_]+$/) c="tables"; print c }'; }
for c in $(category < "$a" | sort -u; category < "$b" | sort -u); do echo "$c"; done | sort -u | while read -r c; do
  x=$(awk -F'|' -v c="$c" '{ k=$1; if (k ~ /^[a-z_]+\.[a-z_]+$/) k="tables"; if (k==c) print }' "$a" | sort)
  y=$(awk -F'|' -v c="$c" '{ k=$1; if (k ~ /^[a-z_]+\.[a-z_]+$/) k="tables"; if (k==c) print }' "$b" | sort)
  n=$(printf '%s\n' "$x" | grep -c . || true)
  if [[ "$x" == "$y" ]]; then echo "$label: $c: $n identical"
  else
    d=$(diff <(printf '%s\n' "$x") <(printf '%s\n' "$y") | grep -c '^[<>]' || true)
    echo "$label: $c: DIFFERENT ($d differing lines of $n)"; echo x >> "$a.bad"
  fi
done
if [[ -f "$a.bad" ]]; then rm -f "$a.bad"; echo "::error::$label: differences found (details are not printed in public logs)"; exit 1; fi
