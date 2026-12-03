#!/usr/bin/env bash
# Refuse an upload that would push this repository's artifacts past the cap (default 400 MB of
# the free plan's 500 MB), so backups never cause charges or crowd out CI.
#   storage-guard.sh <file-to-upload>      (needs GH_TOKEN with actions:read)
set -euo pipefail
cap_mb="${BACKUP_STORAGE_CAP_MB:-400}"
used=$(gh api --paginate "repos/$GITHUB_REPOSITORY/actions/artifacts?per_page=100" \
  --jq '.artifacts[] | select(.expired | not) | .size_in_bytes' | awk '{s+=$1} END {print s+0}')
new=$(stat -c %s "$1")
total_mb=$(( (used + new) / 1024 / 1024 ))
echo "artifact storage: $((used / 1024 / 1024)) MB used + $((new / 1024 / 1024)) MB new = $total_mb MB (cap $cap_mb MB)"
if (( total_mb > cap_mb )); then
  echo "::error::Backup not uploaded: artifact storage would exceed $cap_mb MB. See docs/runbooks/backup-restore.md (storage limits)."
  exit 1
fi
