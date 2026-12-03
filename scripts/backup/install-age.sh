#!/usr/bin/env bash
# Install a pinned, checksum-verified age release on a Linux runner. Ubuntu's package (1.1.1)
# cannot use post-quantum keys (age1pq1…, added in age 1.3.0); the owner's key is one.
set -euo pipefail
version="v1.4.0"
sha256="63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd" # GitHub release digest
tmp="$(mktemp -d)"
curl -fsSL -o "$tmp/age.tar.gz" "https://github.com/FiloSottile/age/releases/download/$version/age-$version-linux-amd64.tar.gz"
echo "$sha256  $tmp/age.tar.gz" | sha256sum --check --quiet
tar -xzf "$tmp/age.tar.gz" -C "$tmp"
sudo install -m 0755 "$tmp/age/age" "$tmp/age/age-keygen" /usr/local/bin/
rm -rf "$tmp"
age --version
