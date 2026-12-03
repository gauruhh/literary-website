#!/usr/bin/env bash
# Every original recorded in the database must be present with exactly the recorded SHA-256.
# Files without a database row are reported (not an error: an upload may be in progress).
#   check-originals.sh <dir containing originals/ and expected-originals.txt>
set -euo pipefail
dir="$1"; bad=0; checked=0
while read -r sha path; do
  [[ -n "$path" ]] || continue
  checked=$((checked + 1))
  if [[ ! -f "$dir/$path" ]]; then echo "::error::Missing original: $path"; bad=1; continue; fi
  actual=$(sha256sum "$dir/$path" | cut -d' ' -f1)
  [[ "$actual" == "$sha" ]] || { echo "::error::Checksum mismatch: $path"; bad=1; }
done < "$dir/expected-originals.txt"
unlisted=0
while IFS= read -r -d '' f; do
  rel="${f#"$dir"/}"
  awk -v p="$rel" '$2 == p { found = 1 } END { exit !found }' "$dir/expected-originals.txt" || unlisted=$((unlisted + 1))
done < <(find "$dir/originals" -type f -print0)
[[ "$unlisted" -eq 0 ]] || echo "::warning::$unlisted stored file(s) have no media row"
[[ "$bad" -eq 0 ]] || exit 1
echo "originals checked: $checked recorded, all present and matching"
