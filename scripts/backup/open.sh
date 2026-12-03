#!/usr/bin/env bash
# Open a backup: decrypt, unpack and verify every checksum. Fails on any missing, extra or
# changed file.   open.sh <backup.tar.gz.age> <age-identity-file> <empty-output-dir>
set -euo pipefail
umask 077
in="$1"; identity="$2"; out="$3"
mkdir -p "$out"
[[ -z "$(ls -A "$out")" ]] || { echo "Output directory is not empty: $out"; exit 1; }
age -d -i "$identity" "$in" | tar -xzf - -C "$out"
cd "$out"
sha256sum --check --strict --quiet SHA256SUMS
listed=$(($(wc -l < SHA256SUMS)))
present=$(($(find . -type f ! -name SHA256SUMS | wc -l)))
[[ "$listed" -eq "$present" ]] || { echo "File count mismatch: $listed listed, $present present"; exit 1; }
echo "verified $(basename "$in"): $listed files, all checksums match"
