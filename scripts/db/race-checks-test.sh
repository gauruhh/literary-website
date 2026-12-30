#!/usr/bin/env bash
# race-checks.sh takes away its own rows and nobody else's: when it succeeds, when it is told to stop in
# the middle, and after it was killed. (Second independent review, 30 December 2026, finding E.)
# Made-up rows of another reader stand in every table it touches; all tables are compared before and after.
#   race-checks-test.sh <local-db-url>
set -euo pipefail
url="$1"; here="$(cd "$(dirname "$0")" && pwd)"
[[ "$url" =~ @(127\.0\.0\.1|localhost):[0-9]+/ ]] || { echo "::error::Refused: only a database on this machine."; exit 1; }
q() { psql "$url" -v ON_ERROR_STOP=1 -At -q -c "$1"; }
id() { echo "00000000-0000-4000-8000-34000000$1"; }
# Its own rows, by their numbers.
gone() {
  q "delete from private.report_events where about = '$(id 1001)'; delete from public.works where id = '$(id 00b1)';
     delete from auth.users where id in ('$(id 1001)', '$(id 1002)');
     delete from private.deletion_records where id in ('$(id 1001)', '$(id 1002)', '$(id 00c1)', '$(id 00c2)');
     delete from public.audit_log where entity_id in ('$(id 00b1)', '$(id 00c1)', '$(id 1001)', '$(id 1002)')" > /dev/null
}
trap gone EXIT
gone
# The first reader's address looks like those of the checks, on purpose.
q "insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at, email_confirmed_at)
   select ('00000000-0000-4000-8000-34000000100' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'race-guard-' || n || '@example.test',
          '{\"display_name\":\"Placeholder\",\"age_declared\":13}', now(), now(), now() from generate_series(1, 2) n;
   insert into public.works (id, kind, status, slug, lang, title, published_doc, published_version, published_at)
   values ('$(id 00b1)', 'poem', 'published', 'placeholder-race-guard', 'en', 'Placeholder', '{\"type\":\"doc\",\"content\":[]}', 1, now());
   insert into public.comments (id, work_id, user_id, body, status) values ('$(id 00c1)', '$(id 00b1)', '$(id 1001)', 'Placeholder', 'approved');
   insert into public.comment_reports (comment_id, reporter_id, category) values ('$(id 00c1)', '$(id 1002)', 'spam');
   insert into public.reactions (work_id, user_id, kind) values ('$(id 00b1)', '$(id 1002)', 'loved');
   insert into private.report_events (about, reporter) values ('$(id 1001)', '$(id 1002)');
   insert into private.moderation_flags (user_id, kind) values ('$(id 1001)', 'many_reports');
   insert into private.deletion_records (kind, id) values ('comment', '$(id 00c2)')" > /dev/null
# Every row of every table. Only the number of the last list may go up: the checks write two lists.
state() {
  q "select table_schema || '.' || table_name from information_schema.tables where table_type = 'BASE TABLE' and table_schema in ('public', 'private', 'auth') order by 1" | tr -d '\r' |
  while read -r t; do
    row="t::text"; [[ "$t" == private.site_settings ]] && row="(to_jsonb(t) - 'list_seq')::text"
    echo "$t $(q "select count(*) || ' ' || coalesce(md5(string_agg($row, '|' order by $row)), '-') from $t t")"
  done
}
same() { if diff <(echo "$before") <(state); then echo "ok: $1: every other row is there, and nothing else"; else echo "::error::$1: rows were lost, changed or left behind"; exit 1; fi; }
before=$(state)
for t in public.comment_reports private.report_events private.moderation_flags private.deletion_records public.reactions; do
  grep -qE "^$t [1-9]" <<< "$before" || { echo "::error::no row of somebody else in $t: this proves nothing"; exit 1; }
done
"$here/race-checks.sh" "$url"
same "after a successful run"
begun() { for _ in $(seq 100); do [[ "$(q "select count(*) from public.comments where id = '00000000-0000-4000-8000-3300000000c1'")" == 1 ]] && return; sleep 0.1; done; echo "::error::the checks did not begin"; exit 1; }
"$here/race-checks.sh" "$url" > /dev/null 2>&1 & run=$!
begun; sleep 0.5; kill -TERM $run
code=0; wait $run || code=$?
[[ $code != 0 ]] || { echo "::error::it was over before it could be stopped"; exit 1; }
same "told to stop in the middle"
"$here/race-checks.sh" "$url" > /dev/null 2>&1 & run=$!
begun; kill -KILL $run; wait $run 2> /dev/null || true
sleep 3
"$here/race-checks.sh" "$url" > /dev/null
same "killed, and run once more"
