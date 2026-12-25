#!/usr/bin/env bash
# Collect a small bundle of what explains a failed Playwright run, for when the full report is not
# uploaded (artifact-headroom.sh): each failure's error context, its pictures and its recording
# (trace), in that order and smallest first, up to DIAGNOSTICS_CAP_MB (2). What does not fit is
# listed in INDEX.txt. Every failure is also in the job log.
#   failure-diagnostics.sh <output-folder> <test-results-folder>...
# Writes found=true|false to $GITHUB_OUTPUT. It never fails the job and never changes a test result.
set -uo pipefail
cap=$((${DIAGNOSTICS_CAP_MB:-2} * 1048576))
out="$1"
shift
mkdir -p "$out"
total=0
kept=0
collect() { # <file name pattern> <test-results folders>
  local pattern="$1" size file target
  shift
  while IFS=$'\t' read -r size file; do
    [ -n "$file" ] || continue
    if ((total + size > cap)); then
      echo "left out ($((size / 1024)) KB): $file" >> "$out/INDEX.txt"
      continue
    fi
    target="$out/$file"
    mkdir -p "$(dirname "$target")"
    cp "$file" "$target"
    total=$((total + size))
    kept=$((kept + 1))
    echo "kept ($((size / 1024)) KB): $file" >> "$out/INDEX.txt"
  done < <(find "$@" -type f -name "$pattern" -printf '%s\t%p\n' 2> /dev/null | sort -n)
}
for pattern in 'error-context.md' 'test-failed-*.png' 'trace.zip'; do collect "$pattern" "$@"; done
echo "failure diagnostics: $kept files, $((total / 1024)) KB (limit $((cap / 1024)) KB)"
if ((kept > 0)); then found=true; else found=false; fi
echo "found=$found" >> "${GITHUB_OUTPUT:-/dev/stdout}"
exit 0
