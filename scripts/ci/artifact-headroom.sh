#!/usr/bin/env bash
# Decide whether a large CI report may be uploaded, so test evidence never uses the room the
# scheduled backups need (docs/runbooks/backup-restore.md, section 3). Backups refuse to upload
# above BACKUP_STORAGE_CAP_MB (400); CI reports stop at ARTIFACT_CI_CAP_MB (300).
#   artifact-headroom.sh <file-or-folder>...   (needs GH_TOKEN with actions:read)
# Writes upload=true|false to $GITHUB_OUTPUT. It never fails the job and never changes a test
# result: without room, or if the storage cannot be read, the report is skipped with a warning.
set -uo pipefail
cap_mb="${ARTIFACT_CI_CAP_MB:-300}"
decide() {
  echo "upload=$1" >> "${GITHUB_OUTPUT:-/dev/stdout}"
  exit 0
}
paths=()
for path in "$@"; do [ -e "$path" ] && paths+=("$path"); done
if [ ${#paths[@]} -eq 0 ]; then
  echo "nothing to upload: $* does not exist"
  decide false
fi
if ! sizes=$(gh api --paginate "repos/$GITHUB_REPOSITORY/actions/artifacts?per_page=100" \
  --jq '.artifacts[] | select(.expired | not) | .size_in_bytes'); then
  echo "::warning::Artifact storage could not be read, so $* was not uploaded. Test results are unaffected."
  decide false
fi
used=$(awk '{s+=$1} END {printf "%.0f", s}' <<< "$sizes")
# Uncompressed size: never less than what the upload will use.
new=$(find "${paths[@]}" -type f -printf '%s\n' | awk '{s+=$1} END {printf "%.0f", s}')
total_mb=$(((used + new + 1048575) / 1048576))
echo "artifact storage: $((used / 1048576)) MB used + $((new / 1048576)) MB new = $total_mb MB (CI limit $cap_mb MB)"
if ((total_mb > cap_mb)); then
  echo "::warning::$* was not uploaded: CI reports would pass $cap_mb MB and crowd out the backups. Test results are unaffected. Re-run when older reports have expired, or delete superseded ones."
  decide false
fi
decide true
