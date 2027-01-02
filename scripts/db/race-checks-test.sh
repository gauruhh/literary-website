#!/usr/bin/env bash
# race-checks.sh and copy-chain.sh refuse a database that is not theirs, before they write anything (third
# independent review, 30 December 2026, R6). And race-checks.sh takes away its own rows and nobody else's: when
# it succeeds, when it is told to stop in the middle, and after it was killed (second review, finding E).
# Made-up rows of another reader stand in every table it touches; all tables are compared before and after,
# and once more with what was there before this test began.
#   race-checks-test.sh <local-db-url>       a throwaway database (throwaway.sh mark)
set -euo pipefail
url="$1"; here="$(cd "$(dirname "$0")" && pwd)"
"$here/throwaway.sh" check "$url"
q() { psql "$url" -v ON_ERROR_STOP=1 -At -q -c "$1"; }
id() { echo "00000000-0000-4000-8000-34000000$1"; }
# Its own rows, by their numbers.
gone() {
  q "create temp table mine as select r.recovery_id as id from public.reactions r where r.user_id in ('$(id 1001)', '$(id 1002)');
     delete from private.report_events where about = '$(id 1001)'; delete from public.works where id = '$(id 00b1)';
     delete from auth.users where id in ('$(id 1001)', '$(id 1002)');
     delete from private.deletion_records where id in ('$(id 1001)', '$(id 1002)', '$(id 00c1)', '$(id 00c2)') or id in (select id from mine);
     delete from public.audit_log where entity_id in ('$(id 00b1)', '$(id 00c1)', '$(id 1001)', '$(id 1002)')" > /dev/null
}
# Every row of every table. The checks write two lists. So the number of the last list may go up, and with migration
# 33 a deletion gets its number and the list that knows it first; that these two never change again is looked at apart.
state() {
  q "select table_schema || '.' || table_name from information_schema.tables where table_type = 'BASE TABLE' and table_schema in ('public', 'private', 'auth') order by 1" | tr -d '\r' |
  while read -r t; do
    row="t::text"; [[ "$t" == private.site_settings ]] && row="(to_jsonb(t) - 'list_seq' - 'numbered')::text"
    [[ "$t" == private.deletion_records ]] && row="(to_jsonb(t) - 'number' - 'first_list')::text"
    echo "$t $(q "select count(*) || ' ' || coalesce(md5(string_agg($row, '|' order by $row)), '-') from $t t")"
  done
}
trap gone EXIT
gone
empty=$(state)

# Refused: something of a stranger is there, or the mark is not. Then nothing at all may change.
stranger="99999999-9999-4999-8999-99999999999"
strangers_gone() {
  q "delete from auth.users where id::text like '$stranger%'; delete from private.deletion_records where id::text like '$stranger%';
     delete from public.audit_log where entity_id::text like '$stranger%'" > /dev/null; }
trap 'strangers_gone; gone' EXIT
refused() {
  local all; all=$(q "select list_seq from private.site_settings"; state)
  for script in "race-checks.sh $url" "copy-chain.sh before $url" "copy-chain.sh run $url"; do
    # shellcheck disable=SC2086
    if said=$("$here/"$script 2>&1); then echo "::error::$1: ${script%% *} was not refused"; exit 1; fi
    [[ "$said" == *"::error::Refused: $2"* ]] || { echo "::error::$1: another reason: $said"; exit 1; }
  done
  [[ "$all" == "$(q "select list_seq from private.site_settings"; state)" ]] || { echo "::error::$1: something was changed"; exit 1; }
  echo "ok: refused, and nothing was changed: $1"
}
q "insert into private.deletion_records (kind, id) values ('comment', '${stranger}3')" > /dev/null
refused "a deletion record without an account or a work" "there is something of somebody else in this database (deletion records)"
strangers_gone
q "insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
   select ('$stranger' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'stranger-' || n || '@example.test', '{\"display_name\":\"Placeholder\",\"age_declared\":13}', now(), now() from generate_series(1, 2) n;
   insert into private.report_events (about, reporter, created_at) values ('${stranger}1', '${stranger}2', now() - interval '5 days')" > /dev/null
refused "an old report event, which the next report would prune" "there is something of somebody else in this database (accounts, report events)"
if "$here/throwaway.sh" mark "$url" > /dev/null 2>&1; then echo "::error::a database with people in it was marked"; exit 1; fi
strangers_gone
q "drop schema gauruh_throwaway" > /dev/null
refused "an empty database that nobody has marked" "this database is not marked as a throwaway one"
# No mark either when the database cannot be looked at in full (fourth independent review, finding 1): it does
# not answer, there is nothing of ours in it, a table is missing, or one may not be read.
unmarked() {
  if "$here/throwaway.sh" mark "$2" > /dev/null 2>&1; then echo "::error::$1: marked"; exit 1; fi
  [[ "$(psql "${3:-$2}" -v ON_ERROR_STOP=1 -At -c "select to_regnamespace('gauruh_throwaway') is null" | tr -d '\r')" == t ]] || { echo "::error::$1: a mark was left"; exit 1; }
  echo "ok: not marked: $1"
}
bare="${url%/*}/gauruh_bare"
unmarked "a database that does not answer" "${url%/*}/gauruh_nowhere" "$url"
q "drop database if exists gauruh_bare" > /dev/null; q "create database gauruh_bare template template0" > /dev/null
unmarked "an empty one without our tables" "$bare"
q "drop database gauruh_bare" > /dev/null
q "alter table private.moderation_flags rename to moderation_flags_away" > /dev/null
unmarked "one table is missing" "$url"
q "alter table private.moderation_flags_away rename to moderation_flags" > /dev/null
"$here/throwaway.sh" mark "$url"
[[ "$empty" == "$(state)" ]] || { echo "::error::the refusals left something behind"; exit 1; }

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
numbers() { q "select concat_ws(' ', to_jsonb(d) ->> 'number', to_jsonb(d) ->> 'first_list') from private.deletion_records d where d.id = '$(id 00c2)'"; }
same() {
  # Its number and its first list: given once, by the first run, and then for good.
  local now; now=$(numbers); kept=${kept:-$now}
  [[ "$now" == "$kept" ]] || { echo "::error::$1: the number of somebody else's deletion was changed"; exit 1; }
  if diff <(echo "$before") <(state); then echo "ok: $1: every other row is there, and nothing else"; else echo "::error::$1: rows were lost, changed or left behind"; exit 1; fi; }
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
gone
[[ "$empty" == "$(state)" ]] || { echo "::error::this test left something of its own behind"; exit 1; }
echo "ok: every table is as it was before this test began"
