#!/usr/bin/env bash
# Seal a backup: checksum every file, tar, encrypt with age, verify the result is ciphertext,
# then destroy the plaintext. Nothing unencrypted ever leaves this script.
#   seal.sh <plaintext-dir> <output.tar.gz.age> <age-recipient>
set -euo pipefail
umask 077
src="$1"; out="$2"; recipient="$(printf '%s' "$3" | tr -d '[:space:]')" # tolerate a pasted newline
# Post-quantum recipients only (age1pq1…): legacy X25519 keys may become decryptable in future.
[[ "$recipient" == age1pq1* ]] || { echo "::error::The recipient is not a post-quantum age public key (age1pq1…)"; exit 1; }
[[ -d "$src" ]] || { echo "::error::No such directory: $src"; exit 1; }

( cd "$src" && find . -type f ! -name SHA256SUMS -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum > SHA256SUMS )
files=$(($(wc -l < "$src/SHA256SUMS")))
tar -C "$src" -czf - . | age -r "$recipient" -o "$out"

# The artifact must be an age file; never upload anything else.
[[ "$(head -c 21 "$out")" == "age-encryption.org/v1" ]] || { echo "::error::Output is not age-encrypted"; exit 1; }
if tar -tzf "$out" >/dev/null 2>&1; then echo "::error::Output is a readable archive"; exit 1; fi

find "$src" -type f -exec shred -u {} +
rm -rf "$src"
echo "sealed $(basename "$out"): $files files, $(stat -c %s "$out") bytes, sha256 $(sha256sum "$out" | cut -d' ' -f1)"
