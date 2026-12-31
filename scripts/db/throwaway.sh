#!/usr/bin/env bash
# The checks with two connections and the copy chain write, prune and change settings. They run only in a
# database that was made for them: being on this machine does not make one a throwaway one, and neither does
# having no readers (third independent review, 30 December 2026, R6).
#   throwaway.sh mark <local-db-url>     says so, once, right after the database was made. Refused unless
#                                        there is not a single row of anybody in it
#   throwaway.sh check <local-db-url>    refuses, before anything is written, a database that is not marked or
#                                        in which something is that these checks have not made up themselves
# The mark is an empty schema, "gauruh_throwaway". No migration makes it, so no real database has it.
set -euo pipefail
step="${1:-}"; url="${2:-}"
[[ "$url" =~ @(127\.0\.0\.1|localhost):[0-9]+/ ]] || { echo "::error::Refused: only a database on this machine."; exit 1; }
q() { psql "$url" -v ON_ERROR_STOP=1 -At -q -c "$1" | tr -d '\r'; }
marked() { [[ "$(q "select to_regnamespace('gauruh_throwaway') is not null")" == t ]]; }
case "$step" in
mark)
  # Looked at and marked in one statement, by the database itself: whatever goes wrong on the way, there is no
  # mark (fourth independent review, 1 January 2027: a list of tables that could not be read looked like none).
  # Every table of ours but the settings, which every database has, and the accounts; also those that this
  # user may not read, which is an error and not "nothing".
  psql "$url" -v ON_ERROR_STOP=1 -At -q > /dev/null <<'SQL' || { echo "::error::Refused: this is not a new, complete database that can be looked at in full. Nothing was marked."; exit 1; }
do $$
declare
  t text;
  v_missing text;
  v_there boolean;
begin
  set local row_security = off;
  -- What there is since migration 31 and what the checks write to. One that is missing: not our database, or half of one.
  select string_agg(n, ', ') into v_missing from unnest(array['auth.users', 'public.profiles', 'public.works', 'public.comments',
    'public.reactions', 'public.comment_reports', 'public.audit_log', 'public.terms_acceptances', 'private.site_settings',
    'private.support_requests', 'private.report_events', 'private.deletion_records', 'private.moderation_flags']) n where to_regclass(n) is null;
  if v_missing is not null then
    raise exception 'missing: %', v_missing;
  end if;
  for t in select c.oid::regclass::text from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
           where c.relkind in ('r', 'p') and (n.nspname in ('public', 'private') and c.relname <> 'site_settings' or n.nspname = 'auth' and c.relname = 'users')
  loop
    execute 'select exists (select 1 from ' || t || ')' into v_there;
    if v_there then
      raise exception 'there is something in %', t;
    end if;
  end loop;
  create schema if not exists gauruh_throwaway;
end $$;
SQL
  marked || { echo "::error::Refused: the mark is not there."; exit 1; } ;;
check)
  marked || { echo "::error::Refused: this database is not marked as a throwaway one (scripts/db/throwaway.sh mark)."; exit 1; }
  # The made-up people of race-checks.sh, of its own test, and of copy-chain.sh; and the only work without a fixed number.
  own="^(00000000-0000-4000-8000-3[34]000000|11111111-1111-4111-8111-11111111111)"
  others=$(q "select coalesce(nullif(concat_ws(', ',
    case when exists (select 1 from auth.users where id::text !~ '$own') then 'accounts' end,
    case when exists (select 1 from public.works where id::text !~ '$own' and slug <> 'placeholder-chain') then 'works' end,
    case when exists (select 1 from public.comments where id::text !~ '$own') then 'comments' end,
    case when exists (select 1 from private.support_requests) then 'help requests' end,
    case when exists (select 1 from private.report_events where about::text !~ '$own' or reporter::text !~ '$own' or created_at < now() - interval '1 day') then 'report events' end,
    case when exists (select 1 from private.deletion_records where id::text !~ '$own') then 'deletion records' end), ''), 'nothing')")
  # Said, not only silent: no answer is no permission.
  [[ "$others" == nothing ]] || { echo "::error::Refused: there is something of somebody else in this database (${others:-no answer})."; exit 1; } ;;
*) echo "::error::Use: throwaway.sh mark | check <local-db-url>"; exit 1 ;;
esac
