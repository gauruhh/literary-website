-- Migration 20261230150000: the periods in one place, the earlier reminders for privacy requests and a
-- reader's own records. Clocks are moved by changing the stored times. Made-up rows only.
begin;
select no_plan();
create function pg_temp.id(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-30000000' || lpad(p, 4, '0'))::uuid; $$;
select tests.create_user(pg_temp.id('a'), 'admin-300@example.test', 'Placeholder Admin');
select tests.make_admin(pg_temp.id('a'));
select tests.create_user(pg_temp.id('100' || n), 'reader-300-' || n || '@example.test', 'Placeholder Reader ' || n) from generate_series(1, 6) n;
select tests.create_work(pg_temp.id('b1'), 'placeholder-periods');
insert into public.comments (id, work_id, user_id, body, status)
  select pg_temp.id('c' || n), pg_temp.id('b1'), pg_temp.id('100' || n), 'Placeholder comment ' || n, 'approved' from generate_series(1, 6) n;
select private.set_server_key(repeat('ef', 32));

select is_empty($$ select n from unnest(private.retention_names()) n where private.kept_for(n) is null $$, 'every kind has a period');

-- ── 1. Flags and kept words: 90 days, longer while a case is open ─────────────────────────
-- 1: nothing open · 2: an open report · 3: an open appeal · 4: a restriction · 5: a request about an
-- appeal · 6: a minute left
insert into private.moderation_flags (user_id, kind, last_at)
  select pg_temp.id('100' || n), 'fast_comments', now() - interval '90 days 1 minute' from generate_series(1, 5) n;
insert into private.moderation_flags (user_id, kind, last_at) values (pg_temp.id('1006'), 'fast_comments', now() - interval '89 days 23 hours 59 minutes');
insert into private.moderation_evidence (user_id, comment_id, body, written_at, what, created_at)
  select user_id, gen_random_uuid(), 'Placeholder kept words', now(), 'removed', last_at from private.moderation_flags;
insert into public.comment_reports (comment_id, reporter_id, category) values (pg_temp.id('c2'), pg_temp.id('1001'), 'spam');
insert into public.account_decisions (id, user_id, level, category, reason, made_at, ends_at) values
  (pg_temp.id('f3'), pg_temp.id('1003'), 1, 'spam', 'Placeholder', now(), null),
  (pg_temp.id('f4'), pg_temp.id('1004'), 5, 'spam', 'Placeholder', now(), null);
insert into public.appeals (decision_id, user_id, body) values (pg_temp.id('f3'), pg_temp.id('1003'), 'Placeholder appeal');
insert into private.support_requests (id, ref, user_id, locale, category, priority, status, words, confirmed_at) values
  (pg_temp.id('95'), 'GAU-2020-30095', pg_temp.id('1005'), 'en', 'appeal', 'high', 'review', '\x00', now());
create function pg_temp.has(p text) returns text language plpgsql as $$
declare v text; begin
  execute format('select string_agg(right(user_id::text, 1), '''' order by user_id) from private.%I', p) into v; return v; end $$;
select is(private.retention_step('flags', true), 2, 'without a case: gone');
select is(pg_temp.has('moderation_flags'), '2356', 'an open report, appeal or request keeps it; a minute early, too');
select is(private.retention_step('evidence', true), 1, 'kept words');
select is(pg_temp.has('moderation_evidence'), '23456', 'also stay while a restriction runs');
-- The cases are decided, the suspension is taken back.
update public.comment_reports set outcome = 'dismissed', resolved_at = now();
update public.appeals set outcome = 'upheld', answered_at = now();
update private.support_requests set status = 'closed', resolved_at = now(), closed_at = now() where id = pg_temp.id('95');
update public.account_decisions set over_at = now(), over_how = 'reversed' where id = pg_temp.id('f4');
select is(private.retention_step('flags', true), 3, 'then they go');
select is(private.retention_step('evidence', true), 4, 'as well');
select is((select count(*)::integer from public.account_decisions where user_id = pg_temp.id('1001')), 0, 'a flag never decided anything');

-- ── 2. Statistics: 25 months ──────────────────────────────────────────────────────────────
insert into private.analytics_site_daily (day, events) values
  ((private.analytics_today() - interval '25 months')::date, 1), ((private.analytics_today() - interval '25 months')::date - 1, 1);
select is(private.retention_step('analytics', false), 1, 'a day after 25 months');
select is(private.retention_step('analytics', true), 1, 'gone');
select is(private.retention_step('analytics', false), 0, 'the other day stays');

-- ── 3. The regular job ────────────────────────────────────────────────────────────────────
insert into private.rate_events (user_id, action, created_at) values
  (pg_temp.id('1001'), 'comment', now() - interval '2 days 1 minute'), (pg_temp.id('1001'), 'comment', now() - interval '1 day');
insert into private.work_key_failures (work_id, user_id, created_at) values
  (pg_temp.id('b1'), pg_temp.id('1001'), now() - interval '2 days 1 minute'), (pg_temp.id('b1'), pg_temp.id('1001'), now() - interval '1 day');
insert into private.analytics_salts (day, salt) values (private.analytics_today() - 2, decode(repeat('ab', 32), 'hex')), (private.analytics_today() - 1, decode(repeat('cd', 32), 'hex'));
select set_config('request.headers', json_build_object('x-site-key', repeat('ef', 32))::text, true);
select is(public.run_jobs() ->> 'deleting', 'false', 'still off');
select is((select count(*)::integer from private.rate_events), 1, 'counters: two days');
select is((select count(*)::integer from private.work_key_failures), 1, 'wrong keys: two days');
select is((select count(*)::integer from private.analytics_salts), 1, 'visitor codes: until the end of the next day');
select ok((select jobs_ran_at = now() from private.site_settings), 'the Studio knows it ran');

-- ── 4. Privacy requests: 7, 14 and 21 days ────────────────────────────────────────────────
delete from private.support_requests;
insert into private.support_requests (id, ref, guest_email, locale, category, priority, status, words, open_since, last_at, confirmed_at)
select pg_temp.id(n::text), 'GAU-2020-300' || n, 'guest@example.test', 'en', 'privacy', 'low', 'waiting', '\x00',
       now() - n * interval '1 day' + case when n = 13 then interval '23 hours 59 minutes' else interval '0' end, now(), now()
from unnest(array[13, 14, 21, 28]) n;
insert into private.support_requests (id, ref, guest_email, locale, category, priority, status, words, open_since, last_at, confirmed_at) values
  (pg_temp.id('50'), 'GAU-2020-30050', 'guest@example.test', 'en', 'other', 'low', 'waiting', '\x00', now() - interval '29 days', now() - interval '29 days', now());
insert into private.support_messages (request_id, from_author, body) select id, false, 'Placeholder message' from private.support_requests;
create function pg_temp.row(p text) returns text language sql as $$
  select concat_ws(' ', l ->> 'quiet', l ->> 'quiet_days', l ->> 'priority') from public.support_list('all') l where l ->> 'ref' = 'GAU-2020-300' || p; $$;
create function pg_temp.back(p text, p_time interval) returns void language sql security definer as $$
  update private.support_requests set open_since = open_since - p_time, reviewed_at = reviewed_at - p_time where id = pg_temp.id(p); $$;
grant execute on function pg_temp.back(text, interval) to authenticated;
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select is(pg_temp.row('13'), '7 12 low', 'a first reminder from 7 days, although there was news today');
select is(pg_temp.row('14'), '14 14 high', 'high from 14');
select is(pg_temp.row('21'), '21 21 urgent', 'urgent from 21');
select is(pg_temp.row('50'), '0 29 low', 'the others keep 30 days without news');
select results_eq($$ select open, urgent, waiting, quiet7, quiet14, quiet21, quiet30 from public.support_counts() $$, $$ values (0, 2, 4, 1, 1, 2, 0) $$, 'counted');
select results_eq($$ select l ->> 'ref' from public.support_list('quiet', p_priority => 'urgent') l order by 1 $$, array['GAU-2020-30021', 'GAU-2020-30028'], 'found by what is shown');
select throws_ok($$ select public.support_review(pg_temp.id('28'), true) $$, 'PT409', null, 'never closed for its age');
select public.support_review(pg_temp.id('14'));
select is(pg_temp.row('14'), '0 14 high', 'looked at: away until the next step, and still high');
select pg_temp.back('14', interval '7 days');
select is(pg_temp.row('14'), '21 21 urgent', 'which comes');
select public.support_review(pg_temp.id('14'));
select pg_temp.back('14', interval '7 days');
select is(pg_temp.row('14'), '21 28 urgent', 'then every 7 days');
select public.support_change(pg_temp.id('14'), 'resolved');
select is(pg_temp.row('14'), '0 0 low', 'resolved: over');
select public.support_change(pg_temp.id('14'), 'review');
select is(pg_temp.row('14'), '0 0 low', 'opened again: the days begin again');
select tests.as_owner();
insert into private.support_requests (id, ref, guest_email, locale, category, priority, status, words, open_since) values
  (pg_temp.id('60'), 'GAU-2020-30060', 'guest@example.test', 'en', 'privacy', 'high', 'submitted', '\x00', now() - interval '20 days');
update private.support_requests set confirmed_at = now() where id = pg_temp.id('60');
select ok((select open_since = now() from private.support_requests where id = pg_temp.id('60')), 'a guest''s begins when it is confirmed');

-- ── 5. A reader's own records ─────────────────────────────────────────────────────────────
insert into private.moderation_evidence (user_id, comment_id, body, written_at, what, reports) values
  (pg_temp.id('1001'), pg_temp.id('e1'), 'Placeholder removed words', now(), 'removed', '[{"category":"hate"}]'),
  (pg_temp.id('1001'), pg_temp.id('e2'), 'Placeholder withdrawn words', now(), 'withdrawn', '[{"category":"hate"}]'),
  (pg_temp.id('1002'), pg_temp.id('e3'), 'Placeholder of another', now(), 'removed', '[]');
select tests.authenticate_as(pg_temp.id('1001'));
select is(jsonb_array_length(public.my_records() -> 'removed_comments'), 1, 'their own removed words');
select is(public.my_records() #>> '{reports_sent,0,category}', 'spam', 'and the kind of report they sent');
select ok(public.my_records()::text !~ 'hate|withdrawn|another|reporter', 'never that somebody reported them, and nothing of others');
select tests.as_anon();
select throws_ok($$ select public.my_records() $$, '42501', null, 'not for guests');
select * from finish();
rollback;
