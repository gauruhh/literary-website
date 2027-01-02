-- Migration 20261228170000_retention: nothing goes before the owner switches it on, then only what
-- has run its time. Clocks are moved by changing the stored times. Made-up rows only.
begin;
select no_plan();
create function pg_temp.id(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-26000000' || lpad(p, 4, '0'))::uuid; $$;
select tests.create_user(pg_temp.id('a'), 'admin-260@example.test', 'Placeholder Admin');
select tests.make_admin(pg_temp.id('a'));
select tests.create_user(pg_temp.id('1001'), 'reader-260a@example.test', 'Placeholder Reader A');
select tests.create_user(pg_temp.id('1002'), 'reader-260b@example.test', 'Placeholder Reader B');
select tests.create_work(pg_temp.id('b1'), 'placeholder-retention');
insert into public.comments (id, work_id, user_id, body, status) values
  (pg_temp.id('c1'), pg_temp.id('b1'), pg_temp.id('1001'), 'Placeholder comment', 'approved');
select private.set_server_key(repeat('ef', 32));
delete from public.audit_log; delete from public.notifications; delete from private.outbox;

select tests.as_anon();
select throws_ok($$ select public.run_jobs() $$, '42501', null, 'only the site''s server runs the job');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select throws_ok($$ select public.run_jobs() $$, '42501', null, 'not even the author''s browser');
select tests.as_owner();
select set_config('request.headers', json_build_object('x-site-key', repeat('ef', 32))::text, true);

-- Of each kind: one whose time is over and one that has a minute left.
insert into public.audit_log (action, entity, created_at) values
  ('placeholder.old', 'x', now() - interval '90 days 1 minute'), ('placeholder.new', 'x', now() - interval '89 days 23 hours 59 minutes');
insert into public.notifications (user_id, kind, created_at) values
  (pg_temp.id('1001'), 'policy', now() - interval '90 days 1 minute'), (pg_temp.id('1001'), 'policy', now() - interval '89 days 23 hours 59 minutes');
insert into private.support_requests (id, ref, user_id, guest_email, locale, category, priority, status, words, created_at, resolved_at, closed_at, confirmed_at) values
  (pg_temp.id('d1'), 'GAU-2020-00001', pg_temp.id('1001'), null, 'en', 'other', 'normal', 'resolved', '\x00', now() - interval '2 years', now() - interval '12 months' - interval '14 days 1 minute', null, now()),
  (pg_temp.id('d2'), 'GAU-2020-00002', pg_temp.id('1001'), null, 'en', 'other', 'normal', 'closed', '\x00', now() - interval '2 years', now() - interval '18 months', now() - interval '12 months' + interval '1 minute', now()),
  (pg_temp.id('d6'), 'GAU-2020-00006', pg_temp.id('1001'), null, 'en', 'other', 'normal', 'resolved', '\x00', now() - interval '2 years', now() - interval '12 months 1 minute', null, now()),
  (pg_temp.id('d3'), 'GAU-2020-00003', pg_temp.id('1001'), null, 'en', 'other', 'normal', 'review', '\x00', now() - interval '5 years', null, null, now()),
  (pg_temp.id('d4'), 'GAU-2020-00004', null, 'guest@example.test', 'en', 'other', 'normal', 'submitted', '\x00', now() - interval '49 hours', null, null, null),
  (pg_temp.id('d5'), 'GAU-2020-00005', null, 'guest@example.test', 'en', 'other', 'normal', 'submitted', '\x00', now() - interval '47 hours', null, null, null);
insert into private.support_messages (id, request_id, from_author, body)
  select pg_temp.id('e' || n), pg_temp.id('d' || n), false, 'Placeholder message' from generate_series(1, 6) n;
insert into private.support_files (request_id, message_id, path, bytes, width, height, stored_at)
  select pg_temp.id('d' || n), pg_temp.id('e' || n), 'requests/placeholder-' || n || '.webp', 1, 1, 1, now() from generate_series(1, 2) n;
insert into public.comment_reports (comment_id, reporter_id, category, outcome, resolved_at) values
  (pg_temp.id('c1'), pg_temp.id('1002'), 'spam', null, null);
update public.comment_reports set outcome = 'dismissed', resolved_at = now() - interval '91 days';
insert into private.moderation_evidence (user_id, comment_id, body, written_at, what, created_at) values
  (pg_temp.id('1001'), pg_temp.id('f1'), 'Placeholder', now(), 'removed', now() - interval '91 days'),
  (pg_temp.id('1002'), pg_temp.id('f2'), 'Placeholder', now(), 'removed', now() - interval '91 days'),
  (pg_temp.id('1002'), pg_temp.id('f3'), 'Placeholder', now(), 'removed', now() - interval '89 days');
insert into public.account_decisions (user_id, level, category, reason, made_at) values (pg_temp.id('1001'), 5, 'threats', 'Placeholder', now() - interval '1 year');
insert into private.moderation_archive (category, level, how, month, expires_at) values
  ('spam', 1, 'time_over', '2026-01-01', now()), ('spam', 1, 'time_over', '2026-01-01', now() + interval '1 minute');
insert into private.outbox (kind, done_at, outcome) values
  ('author_support', now() - interval '31 days', 'sent'), ('author_support', now() - interval '29 days', 'sent');

create function pg_temp.left() returns text language sql as $$
  select concat_ws(' ', (select count(*) from public.audit_log where action like 'placeholder.%'), (select count(*) from public.notifications),
    (select count(*) from private.support_requests), (select count(*) from public.comment_reports),
    (select count(*) from private.moderation_evidence), (select count(*) from private.moderation_archive), (select count(*) from private.outbox)); $$;

-- ── Off: only counted ─────────────────────────────────────────────────────────────────────
select results_eq($$ select name, rows from private.retention_due() $$, $$ values ('security', 1), ('sign_ins', 0), ('unconfirmed', 0), ('support', 1),
  ('support_unconfirmed', 1), ('notices', 1), ('reports', 1), ('evidence', 1), ('flags', 0), ('archive', 1), ('email', 1),
  ('analytics', 0), ('barred', 0), ('deletions', 0) $$, 'what would go');
select is(public.run_jobs() ->> 'deleting', 'false', 'off when the migration is applied');
select is(pg_temp.left(), '2 2 6 1 3 2 2', 'nothing is gone');

-- ── On ────────────────────────────────────────────────────────────────────────────────────
update private.site_settings set retention_enabled = true;
select is((public.run_jobs() -> 'retention' ->> 'support')::integer, 1, 'on: the job deletes');
select is(pg_temp.left(), '1 1 4 0 2 1 1', 'one of each kind');
select is(pg_temp.left(), '1 1 4 0 2 1 1', 'and a second run nothing more') from (select public.run_jobs()) x;
select results_eq($$ select ref from private.support_requests order by ref $$, array['GAU-2020-00002', 'GAU-2020-00003', 'GAU-2020-00005', 'GAU-2020-00006'],
  'an unresolved request stays, however old, and 12 months count from the final closure');
select is((select count(*)::integer from private.support_messages), 4, 'the messages go with their request');
select results_eq($$ select path from private.file_removals $$, array['requests/placeholder-1.webp'], 'and its picture is left for the job');
select is((select count(*)::integer from private.moderation_evidence where user_id = pg_temp.id('1001')), 1, 'evidence stays while a restriction runs');
select results_eq($$ select count(*)::integer from public.account_decisions $$, array[1], 'and so does the decision');
select results_eq($$ select (select count(*)::integer from public.comments), (select count(*)::integer from public.profiles), (select count(*)::integer from public.works) $$,
  $$ values (1, 3, 1) $$, 'comments, accounts and works are never touched');
select throws_ok($$ select private.retention_step('everything', true) $$, '20000', null, 'only the known kinds');

select * from finish();
rollback;
