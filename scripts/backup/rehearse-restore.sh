#!/usr/bin/env bash
# Option B restoration rehearsal, the runner half (docs/plans/option-b-restore-rehearsal.md).
# The same script runs in the fabricated proof (local stacks) and in the owner-approved hosted
# rehearsal. In order:
#   1. verify the target (check-rehearsal-target.sh) and that it is a NEW, EMPTY project;
#   2. fetch the two re-sealed backups from its private inbox bucket, then delete the inbox;
#   3. open them with the one-time key (every checksum verified);
#   4. restore the database (restore-db.sh refuses a non-empty target or the source);
#   5. compare data, structure and security with the source's fingerprints, and the schema and
#      roles dumps with the backup's own;
#   6. probe access control on the restored copy;
#   7. restore every media file, read each back and check it against its recorded SHA-256.
# Prints only counts, pass/fail lines, timings and the re-sealed files' SHA-256: never names,
# rows, text or credentials.
#
# Environment:
#   TARGET_KIND, TARGET_DB_URL, S3_ENDPOINT, S3_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
#                      the restore project (see check-rehearsal-target.sh)
#   ONE_TIME_IDENTITY  file holding the one-time age identity (never the owner's real key)
#   EXPECTED_DIR       catalog.txt and data.txt: the source's drill-catalog.sql and
#                      drill-fingerprint.sql output, taken read-only
#   W                  private work area; the workflow shreds it afterwards, also on failure
#   SOURCE_DB_URL      optional: the source, which may never be the target
#   INBOX              optional: the inbox bucket (default rehearsal-inbox)
#   SUPABASE_CLI       pinned CLI (schema and roles dumps)
set -euo pipefail
umask 077
here="$(cd "$(dirname "$0")" && pwd)"
inbox="${INBOX:-rehearsal-inbox}"
cli="${SUPABASE_CLI:-supabase@3.5.0}"
# Every psql below (also inside restore-db.sh and fetch-originals.sh) reports errors by SQLSTATE
# only: a failed restore must not print a row's values into the public log.
export PSQLRC="$here/psqlrc-quiet"
[[ "$inbox" =~ ^[a-z0-9][a-z0-9-]{2,62}$ ]] || { echo "::error::Invalid inbox bucket name"; exit 1; }
[[ -n "${W:-}" && -d "$W" ]] || { echo "::error::No private work area"; exit 1; }
[[ -f "${ONE_TIME_IDENTITY:-}" ]] || { echo "::error::No one-time identity"; exit 1; }
[[ -s "${EXPECTED_DIR:-}/catalog.txt" && -s "$EXPECTED_DIR/data.txt" ]] || { echo "::error::No source fingerprints"; exit 1; }

# ── 1. Target ─────────────────────────────────────────────────────────────────────────────
"$here/check-rehearsal-target.sh"
q() { psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 -At -c "$1"; }
ro() { psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 -q \
         -c 'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY' -f "$1" -c 'COMMIT'; }
s3() { aws s3 "$@" --endpoint-url "$S3_ENDPOINT" --region "$S3_REGION" --only-show-errors; }
state=$(q "select (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                    where n.nspname in ('public', 'private') and c.relkind in ('r', 'p'))
           || ' ' || (select count(*) from auth.users)
           || ' ' || (select count(*) from storage.buckets where id <> '$inbox')
           || ' ' || (select count(*) from storage.objects where bucket_id <> '$inbox')")
[[ "$state" == "0 0 0 0" ]] || {
  echo "::error::Rehearsal refused: the target is not a new, empty project (tables, users, buckets, files: $state). Nothing was changed."
  exit 1
}
echo "target: new and empty"
t0=$(date +%s)

# ── 2. Inbox ──────────────────────────────────────────────────────────────────────────────
mkdir -p "$W/inbox"
s3 cp "s3://$inbox/" "$W/inbox/" --recursive
mapfile -t names < <(find "$W/inbox" -type f -printf '%f\n' | sort)
db_file=""; media_file=""
for n in "${names[@]}"; do
  if [[ "$n" =~ ^db-backup-([0-9]{8}T[0-9]{6}Z)\.tar\.gz\.age$ ]]; then db_file="$n"; db_stamp="${BASH_REMATCH[1]}"
  elif [[ "$n" =~ ^media-backup-([0-9]{8}T[0-9]{6}Z)\.tar\.gz\.age$ ]]; then media_file="$n"; media_stamp="${BASH_REMATCH[1]}"; fi
done
[[ "${#names[@]}" == 2 && -n "$db_file" && -n "$media_file" ]] || {
  echo "::error::The inbox must hold exactly one db-backup and one media-backup file (found ${#names[@]} file(s))"; exit 1; }
[[ "$db_stamp" == "$media_stamp" ]] || { echo "::error::The two files come from different Backup runs"; exit 1; }
for f in "$db_file" "$media_file"; do
  [[ "$(head -c 21 "$W/inbox/$f")" == "age-encryption.org/v1" ]] || { echo "::error::$f is not age-encrypted"; exit 1; }
  echo "fetched $f: $(stat -c %s "$W/inbox/$f") bytes, sha256 $(sha256sum "$W/inbox/$f" | cut -d' ' -f1)"
done
s3 rm "s3://$inbox/" --recursive
aws s3 rb "s3://$inbox" --endpoint-url "$S3_ENDPOINT" --region "$S3_REGION" > /dev/null
[[ "$(q "select (select count(*) from storage.buckets) + (select count(*) from storage.objects)")" == 0 ]] || {
  echo "::error::The inbox could not be removed"; exit 1; }
echo "inbox emptied and removed (backup $db_stamp)"

# ── 3. Open ───────────────────────────────────────────────────────────────────────────────
"$here/open.sh" "$W/inbox/$db_file" "$ONE_TIME_IDENTITY" "$W/db"
"$here/open.sh" "$W/inbox/$media_file" "$ONE_TIME_IDENTITY" "$W/media"
t_open=$(date +%s)

# ── 4. Database ───────────────────────────────────────────────────────────────────────────
local_only=""; [[ "$TARGET_KIND" == local ]] && local_only=1
RESTORE_TO_COMPARE=1 RESTORE_TARGET_LOCAL_ONLY="$local_only" SOURCE_DB_URL="${SOURCE_DB_URL:-}" \
  "$here/restore-db.sh" "$W/db" "$TARGET_DB_URL"
t_db=$(date +%s)

# ── 5. Compare ────────────────────────────────────────────────────────────────────────────
ro "$here/drill-fingerprint.sql" > "$W/data-restored.txt"
ro "$here/drill-catalog.sql" > "$W/catalog-restored.txt"
ok=0
"$here/compare-fingerprints.sh" "data" "$EXPECTED_DIR/data.txt" "$W/data-restored.txt" || ok=1
"$here/compare-fingerprints.sh" "structure and security" "$EXPECTED_DIR/catalog.txt" "$W/catalog-restored.txt" || ok=1
npx -y "$cli" db dump --remote="$TARGET_DB_URL" -f "$W/schema-restored.sql" > /dev/null 2>&1
if cmp -s "$W/db/schema.sql" "$W/schema-restored.sql"; then echo "schema dump: identical"
else echo "schema dump: DIFFERENT ($(diff "$W/db/schema.sql" "$W/schema-restored.sql" | grep -c '^[<>]' || true) lines; not printed)"; ok=1; fi
npx -y "$cli" db dump --remote="$TARGET_DB_URL" --role-only -f "$W/roles-restored.sql" > /dev/null 2>&1
if cmp -s "$W/db/roles.sql" "$W/roles-restored.sql"; then echo "roles dump: identical"
else echo "roles dump: DIFFERENT (not printed)"; ok=1; fi
short=$(q "select (select count(*) from private.analytics_salts) + (select count(*) from private.analytics_visitors)
           + (select count(*) from private.analytics_visitor_works)")
if [[ "$short" == 0 ]]; then echo "analytics: no salt or visitor identifier restored"; else echo "::error::analytics identifiers restored"; ok=1; fi
awk -F'|' '{ split($1, a, "."); n[a[1]]++; r[a[1]] += $2 }
           END { for (s in n) printf "restored %s: %d tables, %d rows\n", s, n[s], r[s] }' "$W/data-restored.txt" | sort
[[ "$ok" == 0 ]] || { echo "::error::The restored database differs from the source"; exit 1; }

# ── 6. Access control ─────────────────────────────────────────────────────────────────────
# The probes' own messages carry counts only, so they keep their normal wording here.
PSQLRC=/dev/null psql "$TARGET_DB_URL" -q -f "$here/access-probes.sql"

# ── 7. Media ──────────────────────────────────────────────────────────────────────────────
"$here/restore-media.sh" "$W/media"
"$here/fetch-originals.sh" "$TARGET_DB_URL" "$W/again"
cmp -s <(sort "$W/media/expected-originals.txt") <(sort "$W/again/expected-originals.txt") || {
  echo "::error::The restored media records differ from the backup's"; exit 1; }
diff -rq "$W/media/originals" "$W/again/originals" > /dev/null && diff -rq "$W/media/derived" "$W/again/derived" > /dev/null || {
  echo "::error::A file read back from the restored project differs from the backup"; exit 1; }
rows=$(q "select count(*) from public.media")
typed=$(q "select count(*) from public.media m join storage.objects o
           on o.bucket_id = 'media-private' and o.name = m.private_path and o.metadata ->> 'mimetype' = m.mime")
[[ "$rows" == "$typed" ]] || { echo "::error::$typed of $rows restored files have their recorded type"; exit 1; }
echo "media read back from the restored project: $rows files byte-identical to the backup, each with its recorded type"
# The copy was open only to be compared. It ends closed: it may hold people who have left since.
q "do \$\$ begin if to_regprocedure('private.recovery_close()') is not null then perform private.recovery_close(); end if; end \$\$" > /dev/null
t_end=$(date +%s)
echo "timings: fetch and open $((t_open - t0)) s; database restore $((t_db - t_open)) s; checks and media $((t_end - t_db)) s; total $((t_end - t0)) s"
echo "rehearsal passed"
