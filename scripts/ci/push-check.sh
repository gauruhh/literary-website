#!/usr/bin/env bash
# Before a push (docs/runbooks/backup-restore.md, section 3): is there room for the test artifacts
# this push will bring, and is the last Backup recent enough? Reads only; needs `gh` signed in.
#   scripts/ci/push-check.sh [expected growth in MB, default 24]
# 24 MB is the most one push uploads by default when everything fails: Admin auth 5 + Firefox 2,
# public site tests 5, design review 2, ordinary Firefox 2 x 5. Exit code 1 when a condition is not met.
set -uo pipefail
grow=$((${1:-24} * 1048576))
repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner) || exit 1
rows=$(gh api --paginate "repos/$repo/actions/artifacts?per_page=100" \
  --jq '.artifacts[] | select(.expired | not) | "\(.size_in_bytes) \(.name)"') || exit 1
read -r all tests < <(awk '{s+=$1; if ($2 !~ /^((db|media)-backup|deletion-list)-/) t+=$1} END {printf "%.0f %.0f\n", s, t}' <<< "$rows")
mb() { awk -v b="$1" 'BEGIN {printf "%.1f", b / 1048576}'; }
bad=0
judge() { # <what> <bytes after the push> <limit in MB>
  if (($2 <= $3 * 1048576)); then echo "ok   $1: $(mb "$2") MB after this push (limit $3 MB)"; else
    echo "WAIT $1: $(mb "$2") MB after this push (limit $3 MB)"
    bad=1
  fi
}
echo "now: $(mb "$all") MB, of it backups $(mb $((all - tests))) MB and test artifacts $(mb "$tests") MB"
judge "all artifacts" $((all + grow)) 300
judge "test artifacts" $((tests + grow)) 200
last=$(gh run list --workflow backup.yml --status success --limit 1 --json createdAt --jq '.[0].createdAt')
hours=$((($(date -u +%s) - $(date -u -d "$last" +%s)) / 3600))
if ((hours < 24)); then echo "ok   last Backup: $last ($hours h ago)"; else
  echo "WAIT last Backup: $last ($hours h ago; must be less than 24)"
  bad=1
fi
echo "also check: no original uploaded since the last originals Backup (media-backup-*)"
exit $bad
