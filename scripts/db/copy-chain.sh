#!/usr/bin/env bash
# A database with people in it is brought up to migration 32, and its list of deletions goes the whole way
# (tests/db/copy-chain.test.ts). It changes settings, so it runs only in a database that has nobody in it
# but its own made-up people: being on this machine does not make a database a throwaway one.
#   copy-chain.sh before <local-db-url>   at migration 31: puts the made-up people there
#   copy-chain.sh run <local-db-url>      after migration 32
set -euo pipefail
step="$1"; url="$2"
[[ "$url" =~ @(127\.0\.0\.1|localhost):[0-9]+/ ]] || { echo "::error::Refused: only a database on this machine."; exit 1; }
q() { psql "$url" -v ON_ERROR_STOP=1 -At -q -c "$1" | tr -d '\r'; }
own="'11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111112'"
others=$(q "select (select count(*) from auth.users where id not in ($own)) + (select count(*) from public.works where slug <> 'placeholder-chain')")
[[ "$others" == 0 ]] || { echo "::error::Refused: there are other people or works in this database."; exit 1; }
case "$step" in
before)
  q "insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at, email_confirmed_at)
     select v.id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'chain-' || v.n || '@example.test',
            jsonb_build_object('display_name', v.n, 'age_declared', 13), now() - interval '9 days', now(), now()
     from (values ('11111111-1111-4111-8111-111111111111', 'Placeholder Admin'), ('11111111-1111-4111-8111-111111111112', 'Placeholder Reader')) v(id, n);
     insert into public.user_roles (user_id, role) values ('11111111-1111-4111-8111-111111111111', 'admin');
     insert into public.works (kind, status, slug, lang, title, published_doc, published_version, published_at)
     values ('poem', 'published', 'placeholder-chain', 'en', 'Placeholder', '{\"type\":\"doc\",\"content\":[]}', 1, now());
     insert into public.reactions (work_id, user_id, kind, shown_as)
     select w.id, '11111111-1111-4111-8111-111111111112', 'loved', null from public.works w where w.slug = 'placeholder-chain';" > /dev/null
  echo "made-up people are there" ;;
run) COPY_CHAIN_DB_URL="$url" npx vitest run --config vitest.db.config.ts ;;
*) echo "::error::before or run"; exit 1 ;;
esac
