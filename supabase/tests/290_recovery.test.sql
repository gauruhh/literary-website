-- Migration 20261230140000: what was deleted stays deleted after an older backup is restored, and the
-- Studio's view of the backups. The "older backup" is made here by putting the rows back.
begin;
select no_plan();
create function pg_temp.id(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-29000000' || lpad(p, 4, '0'))::uuid; $$;
select tests.create_user(pg_temp.id('a'), 'admin-290@example.test', 'Placeholder Admin');
select tests.make_admin(pg_temp.id('a'));
select tests.create_work(pg_temp.id('b1'), 'placeholder-recovery');
select vault.create_secret(repeat('2e', 32), 'email_mark_key');
delete from private.deletion_records;

-- The state of the backup.
create function pg_temp.backup() returns void language plpgsql as $$
begin
  perform tests.create_user(pg_temp.id('100' || n), 'reader-290-' || n || '@example.test', 'Placeholder Reader ' || n)
  from generate_series(1, 4) n where not exists (select 1 from auth.users u where u.id = pg_temp.id('100' || n));
  insert into public.account_decisions (id, user_id, level, category, reason) values
    (pg_temp.id('f1'), pg_temp.id('1001'), 5, 'spam', 'Placeholder') on conflict do nothing;
  insert into public.account_decisions (id, user_id, level, category, reason, over_at, over_how) values
    (pg_temp.id('f2'), pg_temp.id('1002'), 5, 'spam', 'Placeholder', now(), 'reversed') on conflict do nothing;
  insert into public.comments (id, work_id, user_id, parent_id, body, status) values
    (pg_temp.id('c1'), pg_temp.id('b1'), pg_temp.id('1001'), null, 'Placeholder by 1', 'approved'),
    (pg_temp.id('c2'), pg_temp.id('b1'), pg_temp.id('1003'), null, 'Placeholder by 3', 'approved') on conflict do nothing;
  insert into public.comments (id, work_id, user_id, parent_id, body, status) values
    (pg_temp.id('d1'), pg_temp.id('b1'), pg_temp.id('1003'), pg_temp.id('c1'), 'Placeholder reply by 3', 'approved'),
    (pg_temp.id('d2'), pg_temp.id('b1'), pg_temp.id('1001'), pg_temp.id('c2'), 'Placeholder reply by 1', 'approved') on conflict do nothing;
  update public.comments set parent_id = pg_temp.id('c1') where id = pg_temp.id('d1');
  insert into public.reactions (work_id, user_id, kind, shown_as) values
    (pg_temp.id('b1'), pg_temp.id('1001'), 'loved', pg_temp.id('e1')), (pg_temp.id('b1'), pg_temp.id('1003'), 'loved', pg_temp.id('e3')),
    (pg_temp.id('b1'), pg_temp.id('1004'), 'loved', pg_temp.id('e4')) on conflict do nothing;
  -- The backup also knows the numbers of the reactions, and only what was written before it.
  update public.reactions set recovery_id = case user_id when pg_temp.id('1001') then pg_temp.id('a1')
    when pg_temp.id('1003') then pg_temp.id('a3') else pg_temp.id('a4') end;
  update private.site_settings set list_seq = 0, applied_seq = null, histories = histories[1:1];
  update public.reactions set shown_as = case user_id when pg_temp.id('1001') then pg_temp.id('e1')
    when pg_temp.id('1003') then pg_temp.id('e3') else pg_temp.id('e4') end;
  insert into private.support_requests (id, ref, user_id, locale, category, priority, status, words, confirmed_at) values
    (pg_temp.id('91'), 'GAU-2020-29001', pg_temp.id('1001'), 'en', 'other', 'normal', 'review', '\x00', now()),
    (pg_temp.id('92'), 'GAU-2020-29002', pg_temp.id('1003'), 'en', 'other', 'normal', 'review', '\x00', now()) on conflict do nothing;
  update private.support_requests set user_id = pg_temp.id('1001'), status = 'review', resolved_at = null, closed_at = null where id = pg_temp.id('91');
end; $$;
select pg_temp.backup();
delete from private.deletion_records;

-- ── 1. What happens after the backup is noted ─────────────────────────────────────────────
-- Reader 1 (suspended) deletes the account; reader 3 a comment, a reaction; the author a request.
delete from auth.users where id = pg_temp.id('1001');
delete from public.comments where id = pg_temp.id('c2');
delete from public.reactions where shown_as = pg_temp.id('e3');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select public.support_delete(pg_temp.id('92'));
select tests.as_owner();
select results_eq($$ select kind, id from private.deletion_records order by kind, id $$, $$ values
  ('account', pg_temp.id('1001')), ('comment', pg_temp.id('c2')), ('reaction', pg_temp.id('a3')), ('request', pg_temp.id('92')) $$,
  'one line each: kind and number; what goes with an account is not listed again');
select ok((select bool_and(d::text !~* 'placeholder|reader') from private.deletion_records d), 'no name, address or text');
select is((select count(*)::integer from private.barred_emails), 1, 'the suspended address has its mark');
create temp table list as select private.deletion_list() as l;
select ok((select l::text !~* 'placeholder|example|reader' from list), 'nor in the list');
create temp table archived as select count(*) as n from private.moderation_archive;

-- ── 2. The older backup comes back ────────────────────────────────────────────────────────
delete from private.deletion_records; delete from private.barred_emails; delete from private.comment_gaps;
select pg_temp.backup();
insert into private.outbox (kind, user_id) values ('support_reply', pg_temp.id('1001')), ('support_reply', pg_temp.id('1003'));
select is((select count(*)::integer from auth.users where id = pg_temp.id('1001')), 1, 'the deleted account is back');
select throws_ok($$ select private.recovery_reapply((select l from list)) $$, '55000', null, 'first the database is closed');
select private.recovery_close();
select tests.as_anon();
select throws_ok($$ select count(*) from public.works $$, '42501', null, 'closed: no visitor');
select tests.authenticate_as(pg_temp.id('1001'));
select throws_ok($$ select count(*) from public.profiles $$, '42501', null, 'no reader');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select throws_ok($$ select public.support_counts() $$, '42501', null, 'and not the Studio');
select tests.as_owner();
select throws_ok($$ select private.recovery_open() $$, '55000', null, 'it does not open before the list was applied');
select throws_ok($$ select private.recovery_reapply('{}') $$, '22023', null, 'something else is refused');
select throws_ok($$ select private.recovery_reapply((select x || jsonb_build_object('sum', private.list_sum(x)) from (select jsonb_set(l, '{made_at}', '"2020-01-01T00:00:00Z"') x from list) y)) $$, '22023', null, 'and an older list');
select throws_ok($$ select private.recovery_reapply((select l from list)) $$, '55000', null, 'the old database was still in use when it was written: somebody has to say that it is lost');
select throws_ok($$ select private.recovery_open(true) $$, '55000', null, 'still closed');
select throws_ok($$ select private.deletion_list() $$, '55000', null, 'and it gives no list of its own, which would lack what is missing');

-- ── 3. The list is applied ────────────────────────────────────────────────────────────────
create function pg_temp.back() returns jsonb language sql as $$
  select jsonb_object_agg(k, v) from jsonb_each(private.recovery_reapply((select l from list), true)) x(k, v)
  where k in ('account', 'comment', 'reaction', 'request'); $$;
select is(pg_temp.back(), '{"account": 1, "comment": 1, "reaction": 1, "request": 1}', 'what was back');
create function pg_temp.state() returns text language sql as $$
  select concat_ws(' ', (select count(*) from auth.users where id = pg_temp.id('1001')), (select count(*) from public.profiles where id = pg_temp.id('1001')),
    (select string_agg(right(id::text, 2), ',' order by id) from public.comments where work_id = pg_temp.id('b1')),
    (select string_agg(right(shown_as::text, 2), ',' order by shown_as) from public.reactions where work_id = pg_temp.id('b1')),
    (select string_agg(ref || ':' || status || ':' || coalesce(user_id::text, '-'), ',' order by ref) from private.support_requests where ref like 'GAU-2020-29%'),
    (select count(*) from private.barred_emails)); $$;
select is(pg_temp.state(), '0 0 d1 e4 GAU-2020-29001:closed:- 1', 'gone again; what others wrote is still there');
select is((select count(*)::integer from public.comment_placeholders(pg_temp.id('b1'))), 1, 'their reply has its place');
select is((select count(*) from private.moderation_archive), (select n from archived), 'no second record of an old case');
select is((select count(*)::integer from private.outbox where done_at is null), 0, 'no email from before the backup is sent');
select is((select expires_at from private.barred_emails), (select (l #>> '{barred,0,1}')::timestamptz from list), 'the mark keeps its own end');
-- Twice does no harm; and an account that was suspended from the start through a mark stays suspended.
insert into private.barred_accounts (user_id, mark) select pg_temp.id('1003'), b.mark from private.barred_emails b;
select private.recovery_close();
select is(pg_temp.back(), '{"account": 0, "comment": 0, "reaction": 0, "request": 0}', 'a second time finds nothing');
select is(pg_temp.state(), '0 0 d1 e4 GAU-2020-29001:closed:- 1', 'and changes nothing');
select is((select count(*)::integer from private.barred_accounts), 1, 'the suspended account still hangs on its mark');
delete from private.barred_accounts;

-- ── 4. Opening ────────────────────────────────────────────────────────────────────────────
-- Something came back in between: it stays closed.
select tests.create_user(pg_temp.id('1001'), 'reader-290-1@example.test', 'Placeholder');
select throws_ok($$ select private.recovery_open(true) $$, '55000', null, 'not while a deleted account is there');
select private.recovery_reapply((select l from list), true);
select throws_ok($$ select private.recovery_open() $$, '55000', null, 'the old database was still in use when this list was written');
select lives_ok($$ select private.recovery_open(true) $$, 'it is lost: then this one opens');
select tests.as_anon();
select lives_ok($$ select count(*) from public.works $$, 'visitors read again');
select tests.as_owner();
select is((select closed_at from private.site_settings), null, 'and it is written down');
-- Nobody but the database's owner can do any of it.
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select throws_ok($$ select private.recovery_close() $$, '42501', null, 'not through the API');
select throws_ok($$ select private.recovery_open() $$, '42501', null, 'not open');
select throws_ok($$ select private.deletion_list() $$, '42501', null, 'not read');
select throws_ok($$ select * from private.deletion_records $$, '42501', null, 'the table neither');

-- ── 5. Backups in the Studio, and how long a line is needed ───────────────────────────────
select tests.as_owner();
delete from private.backup_log;
update private.deletion_records set deleted_at = now() - interval '200 days' where kind = 'comment';
select is(private.retention_step('deletions', false), 0, 'no copy known: every line stays');
select private.note_backup(now() - interval '100 days');
select private.note_backup(now());
select is((select count(*)::integer from private.backup_log), 1, 'an entry about an automatic one stays 90 days');
select tests.authenticate_as(pg_temp.id('1003'));
select throws_ok($$ select public.backup_state() $$, '42501', null, 'not for readers');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select throws_ok($$ select public.note_copy(now() + interval '1 day') $$, '22023', null, 'no copy from the future');
select public.note_copy(now() - interval '300 days');
select public.note_copy(now() - interval '10 days');
select is(jsonb_array_length(public.backup_state() -> 'copies'), 2, 'two copies');
select ok(public.backup_state() ->> 'automatic' is not null, 'and the automatic one');
select tests.as_owner();
select is(private.retention_step('deletions', false), 0, 'an older copy is still kept: the line is needed');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select throws_ok($$ select public.copy_gone((public.backup_state() #>> '{copies,0,id}')::uuid) $$, 'PT409', null, 'the newest has to stay');
select lives_ok($$ select public.copy_gone((public.backup_state() #>> '{copies,1,id}')::uuid) $$, 'the older one may go');
select throws_ok($$ select public.copy_gone((public.backup_state() #>> '{copies,0,id}')::uuid) $$, 'PT409', null, 'the last one never');
select tests.as_owner();
select is(private.retention_step('deletions', false), 1, 'now nothing needs the line any more');
select is((select count(*)::integer from private.deletion_records where deleted_at > now() - interval '90 days'), 3, 'the younger ones do');
select * from finish();
rollback;
