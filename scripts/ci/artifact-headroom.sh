#!/usr/bin/env bash
# Decide whether a CI report may be uploaded, so test evidence never uses the room the scheduled
# backups need (docs/runbooks/backup-restore.md, section 3). Two limits, both must hold:
#   ARTIFACT_CI_CAP_MB (300)    all artifacts together; backups refuse to upload above
#                               BACKUP_STORAGE_CAP_MB (400)
#   ARTIFACT_TEST_CAP_MB (200)  test artifacts alone, so backups can grow beside them
#   artifact-headroom.sh <file-or-folder>...   (needs GH_TOKEN with actions:read)
# ARTIFACT_NEW_MB: ask for a fixed size instead of measuring the files.
# Writes upload=true|false to $GITHUB_OUTPUT. It never fails the job and never changes a test
# result: without room, or if the storage cannot be read, the report is skipped with a warning.
set -uo pipefail
cap_mb="${ARTIFACT_CI_CAP_MB:-300}"
test_cap_mb="${ARTIFACT_TEST_CAP_MB:-200}"
decide() {
  echo "upload=$1" >> "${GITHUB_OUTPUT:-/dev/stdout}"
  exit 0
}
if [ -n "${ARTIFACT_NEW_MB:-}" ]; then
  new=$((ARTIFACT_NEW_MB * 1048576))
else
  paths=()
  for path in "$@"; do [ -e "$path" ] && paths+=("$path"); done
  if [ ${#paths[@]} -eq 0 ]; then
    echo "nothing to upload: $* does not exist"
    decide false
  fi
  # Uncompressed size: never less than what the upload will use.
  new=$(find "${paths[@]}" -type f -printf '%s\n' | awk '{s+=$1} END {printf "%.0f", s}')
fi
if ! sizes=$(gh api --paginate "repos/$GITHUB_REPOSITORY/actions/artifacts?per_page=100" \
  --jq '.artifacts[] | select(.expired | not) | "\(.size_in_bytes) \(.name)"'); then
  echo "::warning::Artifact storage could not be read, so $* was not uploaded. Test results are unaffected."
  decide false
fi
read -r used tests < <(awk '{s+=$1; if ($2 !~ /^((db|media)-backup|deletion-list)-/) t+=$1} END {printf "%.0f %.0f\n", s, t}' <<< "$sizes")
mb() { echo $((($1 + 1048575) / 1048576)); }
total_mb=$(mb $((used + new)))
tests_mb=$(mb $((tests + new)))
echo "with $(mb "$new") MB more: $total_mb MB of all artifacts (limit $cap_mb MB), $tests_mb MB of test artifacts (limit $test_cap_mb MB)"
if ((total_mb > cap_mb || tests_mb > test_cap_mb)); then
  echo "::warning::$* does not fit beside the backups. Test results are unaffected. Run it again when older reports have expired."
  decide false
fi
decide true
