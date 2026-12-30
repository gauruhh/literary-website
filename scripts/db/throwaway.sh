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
# Every table of ours but the settings, which every database has, and the accounts.
tables() { q "select format('%I.%I', table_schema, table_name) from information_schema.tables where table_type = 'BASE TABLE'
  and (table_schema in ('public', 'private') and table_name <> 'site_settings' or table_schema = 'auth' and table_name = 'users') order by 1"; }
case "$step" in
mark)
  while read -r t; do
    [[ "$(q "select exists (select 1 from $t)")" == f ]] || { echo "::error::Refused: there is something in $t. This is not a new database."; exit 1; }
  done < <(tables)
  q "create schema if not exists gauruh_throwaway" ;;
check)
  [[ "$(q "select to_regnamespace('gauruh_throwaway') is not null")" == t ]] || {
    echo "::error::Refused: this database is not marked as a throwaway one (scripts/db/throwaway.sh mark)."; exit 1; }
  # The made-up people of race-checks.sh, of its own test, and of copy-chain.sh; and the only work without a fixed number.
  own="^(00000000-0000-4000-8000-3[34]000000|11111111-1111-4111-8111-11111111111)"
  others=$(q "select concat_ws(', ',
    case when exists (select 1 from auth.users where id::text !~ '$own') then 'accounts' end,
    case when exists (select 1 from public.works where id::text !~ '$own' and slug <> 'placeholder-chain') then 'works' end,
    case when exists (select 1 from public.comments where id::text !~ '$own') then 'comments' end,
    case when exists (select 1 from private.support_requests) then 'help requests' end,
    case when exists (select 1 from private.report_events where about::text !~ '$own' or reporter::text !~ '$own' or created_at < now() - interval '1 day') then 'report events' end,
    case when exists (select 1 from private.deletion_records where id::text !~ '$own') then 'deletion records' end)")
  [[ -z "$others" ]] || { echo "::error::Refused: there is something of somebody else in this database ($others)."; exit 1; } ;;
*) echo "::error::Use: throwaway.sh mark | check <local-db-url>"; exit 1 ;;
esac
