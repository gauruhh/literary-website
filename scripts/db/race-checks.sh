#!/usr/bin/env bash
# Two things at the same moment (independent review of 2026-12-30). pgTAP has one connection only, so
# these run with two. Made-up accounts and words, in a LOCAL database only; it cleans up after itself.
#   race-checks.sh <local-db-url>
set -euo pipefail
url="$1"
[[ "$url" =~ @(127\.0\.0\.1|localhost):[0-9]+/ ]] || { echo "::error::Refused: only a database on this machine."; exit 1; }
q() { psql "$url" -v ON_ERROR_STOP=1 -At -q -c "$1"; }
id() { echo "00000000-0000-4000-8000-33000000$1"; }
clean() { q "delete from auth.users where email like 'race-%@example.test'; delete from public.works where id = '$(id 00b1)'; delete from private.report_events; delete from private.moderation_flags; delete from private.deletion_records where id = '$(id 00c9)'" > /dev/null; }
trap clean EXIT
clean
q "insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at, email_confirmed_at)
   select ('00000000-0000-4000-8000-33000000100' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'race-' || n || '@example.test',
          '{\"display_name\":\"Placeholder\",\"age_declared\":13}', now(), now(), now() from generate_series(1, 2) n;
   update public.profiles set created_at = now() - interval '9 days' where id = '$(id 1002)';
   insert into public.works (id, kind, status, slug, lang, title, published_doc, published_version, published_at)
   values ('$(id 00b1)', 'poem', 'published', 'placeholder-race', 'en', 'Placeholder', '{\"type\":\"doc\",\"content\":[]}', 1, now());
   insert into public.comments (id, work_id, user_id, body, status) values ('$(id 00c1)', '$(id 00b1)', '$(id 1001)', 'Placeholder', 'approved');
   insert into public.terms_acceptances (user_id, version) select p.id, private.current_terms() from public.profiles p where p.id in ('$(id 1001)', '$(id 1002)') and private.current_terms() is not null" > /dev/null
as_reader() { echo "set local role authenticated; select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"authenticated\",\"aal\":\"aal1\"}', true);"; }
is() { if [[ "$2" == "$3" ]]; then echo "ok: $1"; else echo "::error::$1: $2, expected $3"; exit 1; fi; }

# 1. The author looks at a comment and leaves it, while a serious report about it is on its way.
q "begin; update public.comments set cleared_at = now() where id = '$(id 00c1)'; select pg_sleep(2); commit" > /dev/null & one=$!
sleep 0.7
q "begin; $(as_reader "$(id 1002)") insert into public.comment_reports (comment_id, category, serious) values ('$(id 00c1)', 'threats', true); commit" > /dev/null
wait $one
is "a report does not hide again what the author has just cleared" "$(q "select status from public.comments where id = '$(id 00c1)'")" approved
q "delete from public.comment_reports; update public.comments set cleared_at = null where id = '$(id 00c1)'; delete from private.report_events" > /dev/null
q "begin; $(as_reader "$(id 1002)") insert into public.comment_reports (comment_id, category, serious) values ('$(id 00c1)', 'threats', true); commit" > /dev/null
is "without the author's look it does" "$(q "select status from public.comments where id = '$(id 00c1)'")" hidden

# 2. Two lists at once: the one with the higher number knows at least as much.
out=$(mktemp -d)
q "begin; select private.deletion_list() ->> 'seq'; select pg_sleep(2); commit" > "$out/a" & one=$!
sleep 0.7
q "insert into private.deletion_records (kind, id) values ('comment', '$(id 00c9)')"
q "select l ->> 'seq' || ' ' || (l::text like '%$(id 00c9)%') from (select private.deletion_list() l offset 0) x" > "$out/b"
wait $one
is "the second list has the next number and knows the later deletion" "$(cat "$out/b")" "$(( $(head -1 "$out/a") + 1 )) true"
rm -r "$out"

# 3. One reader, two different reactions at once.
react() { q "begin; $(as_reader "$(id 1002)") insert into public.reactions (work_id, kind) values ('$(id 00b1)', '$1'); select pg_sleep(1); commit" > /dev/null; }
react loved & one=$!
react beautiful & two=$!
wait $one && wait $two
is "one reader, one reaction" "$(q "select count(*) || ' ' || (select loved + beautiful from public.work_engagement where work_id = '$(id 00b1)') from public.reactions where work_id = '$(id 00b1)'")" "1 1"
