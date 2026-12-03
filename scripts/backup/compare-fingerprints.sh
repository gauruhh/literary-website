#!/usr/bin/env bash
# Compare two drill fingerprint files and print ONLY aggregate results: per category, the
# number of items and whether they match. On a difference it prints only counts of missing
# and extra items per schema (public/private/auth/storage): never names, hashes or data.
#   compare-fingerprints.sh <label> <expected-file> <actual-file>
set -euo pipefail
label="$1"; a="$2"; b="$3"; failed=0
# "schema.table|rows|hash" data lines form one category, "tables"; catalog lines start with
# their category. The schema is the part before the first dot of the first qualified name.
keyed() { awk -F'|' '{ c=$1; s=$1; if (c ~ /^[a-z_]+\.[a-z_]+$/) c="tables"; else s=$2;
                       sub(/\..*/, "", s); if (s !~ /^[a-z_]+$/) s="other"; print c "\t" s "\t" $0 }' "$1" | sort; }
ka=$(keyed "$a"); kb=$(keyed "$b")
cats=$( { printf '%s\n' "$ka"; printf '%s\n' "$kb"; } | cut -f1 | grep . | sort -u)
while IFS= read -r c; do
  x=$(printf '%s\n' "$ka" | awk -F'\t' -v c="$c" '$1==c'); y=$(printf '%s\n' "$kb" | awk -F'\t' -v c="$c" '$1==c')
  n=$(printf '%s\n' "$x" | grep -c . || true)
  if [[ "$x" == "$y" ]]; then echo "$label: $c: $n identical"; continue; fi
  failed=1
  # diff exits 1 when the inputs differ: that is expected here, not an error.
  changes=$(diff <(printf '%s
' "$x") <(printf '%s
' "$y") || true)
  detail=$(printf '%s
' "$changes" | awk -F'	' '
    /^[<>] *$/ { next } /^</ { m[$2]++ } /^>/ { e[$2]++ }
    END { for (s in m) printf "%s missing in restored copy: %d; ", s, m[s];
          for (s in e) printf "%s extra in restored copy: %d; ", s, e[s] }')
  echo "$label: $c: DIFFERENT of $n ($detail)"
done <<< "$cats"
if [[ "$failed" == 1 ]]; then echo "::error::$label: differences found (names, definitions and data are not printed)"; exit 1; fi
