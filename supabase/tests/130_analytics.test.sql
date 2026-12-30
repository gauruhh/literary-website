-- Phase 6 · migration 20261213120000_analytics: first-party visitor analytics. Structure and
-- privileges (ST-16), recording and its limits, protected works (authorised reads only, A3),
-- expiry (A4), and the administrator-only reading functions. Fabricated users, placeholder works
-- and placeholder pre-hashes only (64 hex characters standing in for the server's HMAC).
begin;
select no_plan();

-- ── Fixtures (as the owner) ─────────────────────────────────────────────────────────────
select tests.create_user('a6000000-0000-0000-0000-0000000000a1', 'a6-reader@example.test', 'Placeholder A6 Reader');
select tests.create_user('a6000000-0000-0000-0000-0000000000a2', 'a6-other@example.test', 'Placeholder A6 Other');
select tests.create_user('a6000000-0000-0000-0000-0000000000aa', 'a6-admin@example.test');
select tests.make_admin('a6000000-0000-0000-0000-0000000000aa');

select tests.create_work('a6000000-0000-0000-0000-0000000000b1', 'placeholder-a6-public');
select tests.create_work('a6000000-0000-0000-0000-0000000000b2', 'placeholder-a6-protected');
select tests.create_work('a6000000-0000-0000-0000-0000000000b3', 'placeholder-a6-draft', 'draft');
select tests.create_work('a6000000-0000-0000-0000-0000000000b4', 'placeholder-a6-trashed', 'published', now(), true);
insert into public.collections (id, kind, slug, lang, title, status, published_at) values
  ('a6000000-0000-0000-0000-0000000000c1', 'series', 'placeholder-a6-series', 'en', 'Placeholder A6 series', 'published', now()),
  ('a6000000-0000-0000-0000-0000000000c2', 'series', 'placeholder-a6-hidden', 'en', 'Placeholder A6 hidden', 'draft', null);

-- The protected work, and a current grant for reader a1 (a2 has none).
select tests.authenticate_as('a6000000-0000-0000-0000-0000000000aa', 'aal2');
select public.set_work_access_level('a6000000-0000-0000-0000-0000000000b2', 'protected', 'Placeholder-Key-15', true);
select tests.as_owner();
insert into private.work_access_grants (user_id, work_id, key_version)
select 'a6000000-0000-0000-0000-0000000000a1', k.work_id, k.key_version
from private.work_access_keys k where k.work_id = 'a6000000-0000-0000-0000-0000000000b2';

-- ── Structure and privileges (ST-16, A2) ────────────────────────────────────────────────
select is(
  (select string_agg(c.table_name || '.' || c.column_name, ',' order by c.table_name collate "C", c.ordinal_position)
   from information_schema.columns c
   where c.table_schema = 'private' and c.table_name like 'analytics\_%'),
  'analytics_countries_daily.day,analytics_countries_daily.country,analytics_countries_daily.views,analytics_countries_daily.visitor_days,'
  'analytics_daily.day,analytics_daily.page_kind,analytics_daily.locale,analytics_daily.work_id,'
  'analytics_daily.collection_id,analytics_daily.views,analytics_daily.visitor_days,analytics_daily.reads,'
  'analytics_devices_daily.day,analytics_devices_daily.device,analytics_devices_daily.views,analytics_devices_daily.visitor_days,'
  'analytics_referrers_daily.day,analytics_referrers_daily.host,analytics_referrers_daily.views,'
  'analytics_salts.day,analytics_salts.salt,analytics_salts.created_at,'
  'analytics_site_daily.day,analytics_site_daily.visitor_days,analytics_site_daily.events,'
  'analytics_visitor_works.day,analytics_visitor_works.visitor,analytics_visitor_works.work_id,analytics_visitor_works.has_read,'
  'analytics_visitors.day,analytics_visitors.visitor,analytics_visitors.events',
  'the analytics tables hold exactly the approved columns (no address, agent, account or key)'
);
select ok(
  (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'analytics\_%'),
  'RLS is on for every analytics table'
);
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname like 'analytics%' and c.relkind in ('r', 'v', 'm') $$,
  'no analytics table or view is reachable through the Data API'
);
select is_empty(
  $$ select c.relname || ':' || r.role from pg_class c join pg_namespace n on n.oid = c.relnamespace
     cross join (values ('anon'), ('authenticated')) as r (role)
     where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'analytics\_%'
       and (has_table_privilege(r.role, c.oid, 'select') or has_table_privilege(r.role, c.oid, 'insert')
            or has_table_privilege(r.role, c.oid, 'update') or has_table_privilege(r.role, c.oid, 'delete')) $$,
  'visitors and readers have no privilege on any analytics table'
);
select ok(has_function_privilege('anon', 'public.record_visit(text, text, text, text, uuid, uuid, text, text, text)', 'execute'),
  'visitors can record an event');
select ok(
  not has_function_privilege('anon', 'public.analytics_days(date, date)', 'execute')
  and not has_function_privilege('anon', 'public.analytics_works(date, date)', 'execute')
  and not has_function_privilege('anon', 'public.analytics_work_days(uuid, date, date)', 'execute')
  and not has_function_privilege('anon', 'public.analytics_pages(date, date)', 'execute')
  and not has_function_privilege('anon', 'public.analytics_referrers(date, date)', 'execute')
  and not has_function_privilege('anon', 'public.analytics_health()', 'execute'),
  'visitors cannot call any reading function'
);
select is_empty(
  $$ select f || ':' || r.role
     from unnest(array['private.analytics_purge()', 'private.analytics_today()',
                       'private.analytics_daily_ceiling()', 'private.analytics_check(date,date)']) as f,
          (values ('anon'), ('authenticated')) as r (role)
     where has_function_privilege(r.role, f, 'execute') $$,
  'only the Backup job and the service role run expiry and the helpers directly'
);
select is(private.analytics_today(), (now() at time zone 'Asia/Kathmandu')::date,
  'days are Kathmandu calendar days (D5)');

-- ── Recording a public work ─────────────────────────────────────────────────────────────
select tests.as_anon();
select lives_ok($$ select public.record_visit(repeat('a', 64), 'view', 'work', 'en', 'a6000000-0000-0000-0000-0000000000b1') $$,
  'a visitor''s view is accepted');
select tests.as_owner();
select results_eq(
  $$ select views, visitor_days, reads from private.analytics_daily where work_id = 'a6000000-0000-0000-0000-0000000000b1' $$,
  $$ values (1, 1, 0) $$, 'one view and one visitor-day');
select is((select visitor_days from private.analytics_site_daily where day = private.analytics_today()), 1,
  'one site visitor-day');

select tests.as_anon();
select public.record_visit(repeat('a', 64), 'view', 'work', 'en', 'a6000000-0000-0000-0000-0000000000b1');
select public.record_visit(repeat('b', 64), 'view', 'work', 'en', 'a6000000-0000-0000-0000-0000000000b1');
select public.record_visit(repeat('a', 64), 'read', 'work', 'en', 'a6000000-0000-0000-0000-0000000000b1');
select public.record_visit(repeat('a', 64), 'read', 'work', 'en', 'a6000000-0000-0000-0000-0000000000b1');
select tests.as_owner();
select results_eq(
  $$ select views, visitor_days, reads from private.analytics_daily where work_id = 'a6000000-0000-0000-0000-0000000000b1' $$,
  $$ values (3, 2, 1) $$, 'a returning visitor is one visitor-day; a repeated read counts once');
select is((select visitor_days from private.analytics_site_daily where day = private.analytics_today()), 2,
  'two site visitor-days');

-- ── Ignored without an error ────────────────────────────────────────────────────────────
select tests.as_anon();
select lives_ok($$ select public.record_visit('zz', 'view', 'home', 'en') $$, 'a malformed pre-hash is ignored');
select public.record_visit(upper(repeat('c', 64)), 'view', 'home', 'en');
select public.record_visit(null, 'view', 'home', 'en');
select public.record_visit(repeat('c', 64), 'click', 'home', 'en');
select public.record_visit(repeat('c', 64), null, 'home', 'en');
select public.record_visit(repeat('c', 64), 'view', 'home', 'fr');
select public.record_visit(repeat('c', 64), 'view', 'admin', 'en');
select public.record_visit(repeat('c', 64), 'view', 'work', 'en', 'a6000000-0000-0000-0000-0000000000b3');
select public.record_visit(repeat('c', 64), 'view', 'work', 'en', 'a6000000-0000-0000-0000-0000000000b4');
select public.record_visit(repeat('c', 64), 'view', 'work', 'en', 'a6000000-0000-0000-0000-00000000ffff');
select public.record_visit(repeat('c', 64), 'view', 'work', 'en');
select public.record_visit(repeat('c', 64), 'view', 'home', 'en', 'a6000000-0000-0000-0000-0000000000b1');
select public.record_visit(repeat('c', 64), 'read', 'home', 'en');
select public.record_visit(repeat('c', 64), 'view', 'collection', 'en', null, 'a6000000-0000-0000-0000-0000000000c2');
select tests.as_owner();
select results_eq(
  $$ select count(*)::integer, sum(views)::integer from private.analytics_daily $$,
  $$ values (1, 3) $$,
  'malformed, unknown, unpublished, Trashed and mismatched events change nothing');
select is((select events from private.analytics_site_daily where day = private.analytics_today()), 5,
  'ignored events do not even reach the daily counter');

-- ── Other pages, collections and referrers ──────────────────────────────────────────────
select tests.as_anon();
select public.record_visit(repeat('c', 64), 'view', 'home', 'ne', null, null, 'Example.ORG');
select public.record_visit(repeat('c', 64), 'view', 'search', 'ne', null, null, '192.168.0.1');
select public.record_visit(repeat('c', 64), 'view', 'listing', 'en', null, null, 'not a host!');
select public.record_visit(repeat('c', 64), 'view', 'collection', 'en', null, 'a6000000-0000-0000-0000-0000000000c1');
select tests.as_owner();
select results_eq(
  $$ select page_kind, locale, views from private.analytics_daily
     where work_id is null order by page_kind collate "C" $$,
  $$ values ('collection', 'en', 1), ('home', 'ne', 1), ('listing', 'en', 1), ('search', 'ne', 1) $$,
  'pages, interface language and collections are counted');
select results_eq(
  $$ select host, views from private.analytics_referrers_daily order by host collate "C" $$,
  $$ values ('example.org', 1), ('other', 2) $$,
  'referrers are host names only; address literals and invalid names become "other"');

-- ── Protected works (D3, A3) ────────────────────────────────────────────────────────────
select tests.as_anon();
select public.record_visit(repeat('d', 64), 'view', 'work', 'en', 'a6000000-0000-0000-0000-0000000000b2');
select public.record_visit(repeat('d', 64), 'read', 'work', 'en', 'a6000000-0000-0000-0000-0000000000b2');
select public.record_visit(repeat('d', 64), 'view', 'reading', 'en', 'a6000000-0000-0000-0000-0000000000b2');
select public.record_visit(repeat('d', 64), 'read', 'reading', 'en', 'a6000000-0000-0000-0000-0000000000b2');
select public.record_visit(repeat('d', 64), 'view', 'chapter', 'en', 'a6000000-0000-0000-0000-0000000000b2');
select tests.authenticate_as('a6000000-0000-0000-0000-0000000000a2');
select public.record_visit(repeat('e', 64), 'view', 'reading', 'en', 'a6000000-0000-0000-0000-0000000000b2');
select public.record_visit(repeat('e', 64), 'read', 'reading', 'en', 'a6000000-0000-0000-0000-0000000000b2');
select tests.as_owner();
select results_eq(
  $$ select page_kind, views, reads from private.analytics_daily
     where work_id = 'a6000000-0000-0000-0000-0000000000b2' order by page_kind collate "C" $$,
  $$ values ('work', 1, 0) $$,
  'a protected landing view counts; reads and text views without a grant are ignored (anon and an ungranted reader)');

select tests.authenticate_as('a6000000-0000-0000-0000-0000000000a1');
select public.record_visit(repeat('f', 64), 'view', 'reading', 'en', 'a6000000-0000-0000-0000-0000000000b2');
select public.record_visit(repeat('f', 64), 'read', 'reading', 'en', 'a6000000-0000-0000-0000-0000000000b2');
select tests.as_owner();
select results_eq(
  $$ select page_kind, views, reads from private.analytics_daily
     where work_id = 'a6000000-0000-0000-0000-0000000000b2' order by page_kind collate "C" $$,
  $$ values ('reading', 1, 1), ('work', 1, 0) $$,
  'a reader with a current grant: the text view and the estimated read count');

-- The key changes: the grant is outdated, and nothing more is counted for it.
select tests.authenticate_as('a6000000-0000-0000-0000-0000000000aa', 'aal2');
select public.change_work_access_key('a6000000-0000-0000-0000-0000000000b2', 'Placeholder-Key-16');
select tests.authenticate_as('a6000000-0000-0000-0000-0000000000a1');
select public.record_visit(repeat('1', 64), 'view', 'reading', 'en', 'a6000000-0000-0000-0000-0000000000b2');
select public.record_visit(repeat('1', 64), 'read', 'reading', 'en', 'a6000000-0000-0000-0000-0000000000b2');
select tests.as_owner();
select results_eq(
  $$ select page_kind, views, reads from private.analytics_daily
     where work_id = 'a6000000-0000-0000-0000-0000000000b2' order by page_kind collate "C" $$,
  $$ values ('reading', 1, 1), ('work', 1, 0) $$,
  'after a key change the outdated grant records nothing');
select is_empty(
  $$ select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
     join pg_attribute a on a.attrelid = c.oid
     where n.nspname = 'private' and c.relname like 'analytics\_%' and a.attnum > 0
       and a.atttypid = 'uuid'::regtype and a.attname not in ('work_id', 'collection_id') $$,
  'no analytics table has a column that could hold an account id');

-- ── Identifiers ─────────────────────────────────────────────────────────────────────────
select is_empty(
  $$ select 1 from private.analytics_visitors where visitor = decode(repeat('a', 64), 'hex') $$,
  'the pre-hash itself is never stored');
select ok(exists (
  select 1 from private.analytics_visitors v join private.analytics_salts s on s.day = v.day
  where v.visitor = extensions.digest(s.salt || decode(repeat('a', 64), 'hex'), 'sha256')),
  'the stored identifier is the pre-hash combined with the day''s salt');
select tests.as_anon();
select throws_ok($$ select * from private.analytics_salts $$, '42501', null, 'visitors cannot read salts');
select tests.authenticate_as('a6000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select * from private.analytics_visitors $$, '42501', null,
  'not even the administrator reads identifiers through the API');
select tests.as_owner();

-- ── Limits ──────────────────────────────────────────────────────────────────────────────
update private.analytics_visitors v set events = 300
from private.analytics_salts s
where s.day = v.day and v.visitor = extensions.digest(s.salt || decode(repeat('a', 64), 'hex'), 'sha256');
select tests.as_anon();
select public.record_visit(repeat('a', 64), 'view', 'work', 'en', 'a6000000-0000-0000-0000-0000000000b1');
select tests.as_owner();
select is((select views from private.analytics_daily where work_id = 'a6000000-0000-0000-0000-0000000000b1'), 3,
  'a visitor''s events beyond 300 a day are not counted');

update private.analytics_site_daily set events = 200000 where day = private.analytics_today();
select tests.as_anon();
select public.record_visit(repeat('2', 64), 'view', 'home', 'ne');
select tests.as_owner();
select is((select views from private.analytics_daily where page_kind = 'home'), 1,
  'nothing is recorded once the day reaches its ceiling');
select is((select count(*)::integer from private.analytics_visitors), 5,
  'the ceiling stops new identifiers too');

-- ── Reading (administrator with MFA only) ───────────────────────────────────────────────
select tests.authenticate_as('a6000000-0000-0000-0000-0000000000a1', 'aal2');
select throws_ok($$ select * from public.analytics_days(current_date - 7, current_date) $$, '42501', null,
  'a reader cannot read analytics');
select tests.authenticate_as('a6000000-0000-0000-0000-0000000000aa', 'aal1');
select throws_ok($$ select * from public.analytics_works(current_date - 7, current_date) $$, '42501', null,
  'the administrator without two-step sign-in cannot read analytics');
select throws_ok($$ select * from public.analytics_health() $$, '42501', null,
  'nor see their health');
select tests.authenticate_as('a6000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select * from public.analytics_days(current_date - 900, current_date) $$, '22023', null,
  'periods are limited to 800 days');
select results_eq(
  $$ select sum(views)::bigint, sum(reads)::bigint, sum(visitor_days)::bigint
     from public.analytics_days((now() at time zone 'Asia/Kathmandu')::date - 6, (now() at time zone 'Asia/Kathmandu')::date) $$,
  $$ values (9::bigint, 2::bigint, 5::bigint) $$,
  'daily totals: views, estimated reads and site visitor-days');
select is((select count(*)::integer from public.analytics_days((now() at time zone 'Asia/Kathmandu')::date - 6, (now() at time zone 'Asia/Kathmandu')::date)), 7,
  'every day of the period is listed, zero-filled');
select results_eq(
  $$ select work_id, views, visitor_days, reads from public.analytics_works((now() at time zone 'Asia/Kathmandu')::date - 6, (now() at time zone 'Asia/Kathmandu')::date)
     order by work_id $$,
  $$ values ('a6000000-0000-0000-0000-0000000000b1'::uuid, 3::bigint, 2::bigint, 1::bigint),
            ('a6000000-0000-0000-0000-0000000000b2'::uuid, 2::bigint, 2::bigint, 1::bigint) $$,
  'per work: views, visitor-days and estimated reads');
select results_eq(
  $$ select views, visitor_days, reads from public.analytics_work_days('a6000000-0000-0000-0000-0000000000b1', (now() at time zone 'Asia/Kathmandu')::date, (now() at time zone 'Asia/Kathmandu')::date) $$,
  $$ values (3::bigint, 2::bigint, 1::bigint) $$,
  'one work per day');
select results_eq(
  $$ select host, views from public.analytics_referrers((now() at time zone 'Asia/Kathmandu')::date, (now() at time zone 'Asia/Kathmandu')::date) order by host collate "C" $$,
  $$ values ('example.org', 1::bigint), ('other', 2::bigint) $$,
  'referring hosts');
select results_eq(
  $$ select salt_days, visitor_rows, ceiling_days from public.analytics_health() $$,
  $$ values (1, 5::bigint, 1) $$,
  'health: one salt, the identifiers, and the day that reached the ceiling');

-- ── Expiry (A4): salts and identifiers after 2 days, aggregates after 25 months ─────────
select tests.as_owner();
insert into private.analytics_salts (day) values (private.analytics_today() - 2), (private.analytics_today() - 1);
insert into private.analytics_visitors (day, visitor, events) values
  (private.analytics_today() - 2, extensions.digest('old', 'sha256'), 1),
  (private.analytics_today() - 1, extensions.digest('yesterday', 'sha256'), 1);
insert into private.analytics_visitor_works (day, visitor, work_id) values
  (private.analytics_today() - 2, extensions.digest('old', 'sha256'), 'a6000000-0000-0000-0000-0000000000b1');
insert into private.analytics_daily (day, page_kind, locale, views) values
  ((private.analytics_today() - interval '25 months' - interval '1 day')::date, 'home', 'en', 4),
  ((private.analytics_today() - interval '25 months' + interval '1 day')::date, 'home', 'en', 6);
insert into private.analytics_referrers_daily (day, host, views) values
  (private.analytics_today() - 1, 'small.example', 3),
  (private.analytics_today() - 1, 'large.example', 7),
  (private.analytics_today() - 1, 'other', 1);
select private.analytics_purge();
select results_eq(
  $$ select day from private.analytics_salts order by day $$,
  $$ values (private.analytics_today() - 1), (private.analytics_today()) $$,
  'salts older than yesterday are deleted');
select is((select count(*)::integer from private.analytics_visitors where day < private.analytics_today() - 1), 0,
  'identifiers older than yesterday are deleted');
select is((select count(*)::integer from private.analytics_visitor_works where day < private.analytics_today() - 1), 0,
  'per-work identifiers older than yesterday are deleted');
select results_eq(
  $$ select views from private.analytics_daily where page_kind = 'home' and locale = 'en' order by day $$,
  $$ values (4), (6) $$,
  'aggregates older than 25 months wait for the owner''s switch (migration 32)');
select private.retention_step('analytics', true);
select results_eq(
  $$ select views from private.analytics_daily where page_kind = 'home' and locale = 'en' order by day $$,
  $$ values (6) $$,
  'then they are deleted; younger ones kept');
select results_eq(
  $$ select host, views from private.analytics_referrers_daily where day = private.analytics_today() - 1 order by host collate "C" $$,
  $$ values ('large.example', 7), ('other', 4) $$,
  'after the day ends, hosts with fewer than 5 views are merged into "other"');

-- Opening the dashboard purges too.
insert into private.analytics_salts (day) values (private.analytics_today() - 3);
select tests.authenticate_as('a6000000-0000-0000-0000-0000000000aa', 'aal2');
select results_eq(
  $$ select oldest_salt, salt_days from public.analytics_health() $$,
  $$ values ((now() at time zone 'Asia/Kathmandu')::date - 3, 2) $$,
  'the dashboard''s health check reports the late salt (its warning), then deletes it');
select results_eq(
  $$ select oldest_salt from public.analytics_health() $$,
  $$ values ((now() at time zone 'Asia/Kathmandu')::date - 1) $$,
  'after that, the oldest salt is yesterday''s again');
select tests.as_owner();

-- ── Permanent deletion takes a work's statistics with it ────────────────────────────────
delete from public.works where id = 'a6000000-0000-0000-0000-0000000000b1';
select is((select count(*)::integer from private.analytics_daily where work_id = 'a6000000-0000-0000-0000-0000000000b1'), 0,
  'a permanently deleted work leaves no statistics');

select * from finish();
rollback;
