#!/usr/bin/env bash
# Option B rehearsal: verify the restore target BEFORE anything connects to it, and mask its
# credentials in the (public) log. Reads everything from the environment, never from arguments:
#   TARGET_KIND     hosted | local
#   TARGET_DB_URL   the restore project's database
#   S3_ENDPOINT     the restore project's Storage S3 endpoint
#   PROTECTED_REFS  optional, comma-separated extra references that may never be a target; the
#                   references in protected-projects.txt (development, later production) and
#                   SOURCE_DB_URL's reference are always added
#
# hosted: the database URL is a Supabase session-pooler URL (postgres.<ref>, checked and masked
#         by check-db-url.sh), the S3 endpoint is https://<ref>.storage.supabase.co/storage/v1/s3
#         for the SAME reference, and that reference is not a protected project.
# local:  both are on this machine (the fabricated proof in CI).
# Prints only ::add-mask:: lines and one result line; refusals name no value.
set -euo pipefail
refuse() { echo "::error::Rehearsal refused: $1. Nothing was sent to the target."; exit 1; }
url="${TARGET_DB_URL:-}"; s3="${S3_ENDPOINT:-}"; kind="${TARGET_KIND:-}"
[[ -n "$url" && -n "$s3" ]] || refuse "the target database or its storage endpoint is not set"
ref_of() { printf '%s' "$1" | sed -nE 's|^postgresql://postgres\.([a-z0-9]+):.*|\1|p'; }

case "$kind" in
  hosted)
    SUPABASE_DB_URL="$url" "$(dirname "$0")/check-db-url.sh" || refuse "the target database URL has the wrong form"
    ref=$(ref_of "$url")
    s3ref=$(printf '%s' "$s3" | sed -nE 's|^https://([a-z0-9]+)\.storage\.supabase\.co/storage/v1/s3/?$|\1|p')
    if [[ -n "$s3ref" ]]; then echo "::add-mask::$s3ref"; fi
    [[ -n "$ref" ]] || refuse "the target database URL names no project"
    [[ -n "$s3ref" ]] || refuse "the storage endpoint has the wrong form"
    [[ "$ref" == "$s3ref" ]] || refuse "the database and the storage endpoint belong to different projects"
    list="$(dirname "$0")/protected-projects.txt"
    [[ -s "$list" ]] || refuse "the list of protected projects is missing"
    protected="${PROTECTED_REFS:-},$(grep -vE '^\s*(#|$)' "$list" | tr '\n' ',')"
    if [[ -n "${SOURCE_DB_URL:-}" ]]; then protected="$protected,$(ref_of "$SOURCE_DB_URL")"; fi
    for p in ${protected//,/ }; do
      [[ "$ref" != "$p" ]] || refuse "the target is a protected project (development or production)"
    done
    ;;
  local)
    [[ "$url" =~ ^postgresql://[^@]+@(127\.0\.0\.1|localhost):[0-9]+/ ]] || refuse "a local rehearsal may only target a database on this machine"
    [[ "$s3" =~ ^http://(127\.0\.0\.1|localhost):[0-9]+/ ]] || refuse "a local rehearsal may only target storage on this machine"
    ;;
  *) refuse "unknown target kind" ;;
esac
echo "target check: $kind target; database and storage belong to the same project; not a protected project"
