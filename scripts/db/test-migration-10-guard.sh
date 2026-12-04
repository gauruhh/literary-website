#!/usr/bin/env bash
# AM9 regression test for migration 10 (docs/security/m5-migration-10-review.md 10.2).
# Runs ONLY against the throwaway local Supabase stack on the CI runner, which must have been
# started with migrations up to 9 (10a and 10b held back). Fabricated data only; no secrets;
# never connects to a hosted project.
#
# For each kind of pre-existing data, it pushes the pending migrations with the same command
# the owner uses on the hosted project (`supabase db push`), and checks that:
#   - 10b refuses with SQLSTATE 55000 and its own message;
#   - 10b is rolled back completely (no work_parts, public_path and manga_pages still there,
#     no guard function, not recorded), while 10a, a separate transaction, stays recorded;
#   - the fabricated data is untouched.
# Then it removes the data and checks that the same push succeeds (recovery path).
set -euo pipefail
DB="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
cli="${SUPABASE_CLI:-supabase@3.5.0}"
case "$DB" in *127.0.0.1*) ;; *) echo "::error::local stack only"; exit 1 ;; esac

q() { psql "$DB" -v ON_ERROR_STOP=1 -At -q -c "$1"; }
fail() { echo "::error::$1"; exit 1; }

state() {
  q "select coalesce((select string_agg(version, ',' order by version)
                      from supabase_migrations.schema_migrations where version >= '20261204'), '-')
         || ' parts=' || (to_regclass('public.work_parts') is not null)
         || ' public_path=' || exists (select 1 from information_schema.columns
                                       where table_schema = 'public' and table_name = 'media'
                                         and column_name = 'public_path')
         || ' manga_pages=' || (to_regclass('public.manga_pages') is not null)
         || ' guard=' || (to_regprocedure('private.assert_media_empty()') is not null)"
}

# $1 label, $2 expected message fragment, $3 SQL that must still return 1 afterwards
expect_refusal() {
  local out
  if out=$(npx -y "$cli" db push --yes 2>&1); then
    printf '%s\n' "$out" | tail -20; fail "$1: the push succeeded although data exists"
  fi
  printf '%s' "$out" | grep -q "55000" || { printf '%s\n' "$out" | tail -20; fail "$1: no SQLSTATE 55000"; }
  printf '%s' "$out" | grep -qF "$2" || { printf '%s\n' "$out" | tail -20; fail "$1: wrong message"; }
  local s; s=$(state)
  [[ "$s" == "20261204120000 parts=false public_path=true manga_pages=true guard=false" ]] \
    || fail "$1: unexpected state after the refusal: $s"
  [[ "$(q "$3")" == 1 ]] || fail "$1: the fabricated data changed"
  echo "ok: $1 refused (55000), 10b rolled back, 10a kept, data untouched"
}

[[ "$(state)" == "- parts=false public_path=true manga_pages=true guard=false" ]] \
  || fail "start state is not 'migrations 1-9 only': $(state)"
fabricated="00000000-0000-0000-0000-0000000a9001"

# 1. A media row (placeholder metadata, no file).
q "insert into public.media (id, kind, private_path, mime, bytes, sha256)
   values ('$fabricated', 'image', 'originals/fabricated-am9.png', 'image/png', 1, repeat('a', 64))"
expect_refusal "media row" "needs empty media tables and media buckets" \
  "select count(*) from public.media where id = '$fabricated'"
q "delete from public.media where id = '$fabricated'"

# 2 and 3. An object in each media bucket (metadata row only, no bytes). Objects are moved to
# the avatars bucket afterwards rather than deleted: Storage may forbid direct deletes.
for bucket in media-private media-public; do
  q "insert into storage.objects (bucket_id, name) values ('$bucket', 'fabricated-am9-$bucket.png')"
  expect_refusal "object in $bucket" "needs empty media tables and media buckets" \
    "select count(*) from storage.objects where bucket_id = '$bucket' and name = 'fabricated-am9-$bucket.png'"
  q "update storage.objects set bucket_id = 'avatars' where name = 'fabricated-am9-$bucket.png'"
done

# 4. A manga_pages row. In a real database a page needs a media row (foreign key), so the media
# check fires first; to reach the one-time manga_pages check on its own, this throwaway stack
# drops that foreign key and uses a dangling placeholder media id.
q "alter table public.manga_pages drop constraint manga_pages_media_id_fkey"
q "insert into public.works (id, kind, slug, lang) values ('$fabricated', 'story', 'fabricated-am9', 'en')"
q "insert into public.work_sections (id, work_id, position, slug, status)
   values ('$fabricated', '$fabricated', 1, 'fabricated-am9', 'draft')"
q "insert into public.manga_pages (section_id, position, media_id)
   values ('$fabricated', 1, '00000000-0000-0000-0000-0000000a9002')"
[[ "$(q "select count(*) from public.media")" == 0 ]] || fail "media must be empty for case 4"
expect_refusal "manga_pages row" "needs an empty manga_pages table" \
  "select count(*) from public.manga_pages where section_id = '$fabricated'"
q "delete from public.manga_pages where section_id = '$fabricated'"
q "delete from public.works where id = '$fabricated'"

# 5. Recovery: with the data gone, the same push applies 10b.
out=$(npx -y "$cli" db push --yes 2>&1) || { printf '%s\n' "$out" | tail -20; fail "recovery push failed"; }
s=$(state)
[[ "$s" == "20261204120000,20261204120100 parts=true public_path=false manga_pages=false guard=true" ]] \
  || fail "unexpected state after recovery: $s"
echo "ok: recovery push applied 10b; state: $s"
