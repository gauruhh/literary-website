#!/usr/bin/env bash
# Every media file recorded in the database (originals and derived files) must be present with
# exactly the recorded SHA-256. Files without a database row are reported (not an error: an
# upload may be in progress).
#   check-originals.sh <dir containing originals/, derived/ and expected-originals.txt>
# expected-originals.txt: one "<sha256> <path> <mime>" line per file.
set -euo pipefail
dir="$1"; bad=0; checked=0; originals=0
while read -r sha path _mime; do
  [[ -n "$path" ]] || continue
  checked=$((checked + 1))
  [[ "$path" == originals/* ]] && originals=$((originals + 1))
  if [[ ! -f "$dir/$path" ]]; then echo "::error::Missing file: $path"; bad=1; continue; fi
  actual=$(sha256sum "$dir/$path" | cut -d' ' -f1)
  [[ "$actual" == "$sha" ]] || { echo "::error::Checksum mismatch: $path"; bad=1; }
done < "$dir/expected-originals.txt"
unlisted=0
while IFS= read -r -d '' f; do
  rel="${f#"$dir"/}"
  awk -v p="$rel" '$2 == p { found = 1 } END { exit !found }' "$dir/expected-originals.txt" || unlisted=$((unlisted + 1))
done < <(find "$dir/originals" "$dir/derived" -type f -print0 2>/dev/null)
[[ "$unlisted" -eq 0 ]] || echo "::warning::$unlisted stored file(s) have no media row"
[[ "$bad" -eq 0 ]] || exit 1
echo "media checked: $checked recorded ($originals originals, $((checked - originals)) derived), all present and matching"
