-- Phase 5 migration 20261211120000_reader_engagement: email-verified commenting, the database
-- limiter (OI-21, ST-13), administrator removal audit, and deleting one's own account
-- (FR-13, owner decision 3). Fabricated users and placeholder text only.
begin;
select no_plan();

select tests.create_user('11111111-1111-1111-1111-111111111110', 'reader-a@example.test', 'Placeholder Reader A');
select tests.create_user('22222222-2222-2222-2222-222222222220', 'reader-b@example.test', 'Placeholder Reader B');
select tests.create_user('33333333-3333-3333-3333-333333333330', 'unconfirmed@example.test', 'Placeholder Unconfirmed', false);
select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa110', 'admin110@example.test');
select tests.make_admin('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa110');
select tests.create_work('00000000-0000-0000-0000-0000000e0001', 'placeholder-engagement');
select tests.create_work('00000000-0000-0000-0000-0000000e0002', 'placeholder-engagement-two');

-- ── Privileges ──────────────────────────────────────────────────────────────────────────
select ok(not has_function_privilege('anon', 'public.delete_own_account()', 'execute'),
  'anon cannot call delete_own_account');
select ok(has_function_privilege('authenticated', 'public.delete_own_account()', 'execute'),
  'readers can call delete_own_account');
select ok(not has_table_privilege('authenticated', 'private.rate_events', 'select'),
  'readers cannot read the limiter''s events');
select ok(not has_table_privilege('authenticated', 'private.rate_events', 'delete'),
  'readers cannot delete the limiter''s events');
select is(
  (select prosecdef from pg_proc where oid = 'public.delete_own_account()'::regprocedure), false,
  'the public wrapper is SECURITY INVOKER');

-- ── Only email-verified readers comment (FR-15) ─────────────────────────────────────────
select tests.authenticate_as('33333333-3333-3333-3333-333333333330');
select throws_ok(
  $$ insert into public.comments (work_id, body) values ('00000000-0000-0000-0000-0000000e0001', 'Placeholder.') $$,
  '42501', null, 'an unconfirmed address cannot comment');

-- ── Edit limit (10 a minute) ────────────────────────────────────────────────────────────
select tests.authenticate_as('11111111-1111-1111-1111-111111111110');
insert into public.comments (id, work_id, body)
values ('00000000-0000-0000-0000-0000000ec001', '00000000-0000-0000-0000-0000000e0001', 'Placeholder A1.');
select lives_ok($$
  do $do$
  begin
    for i in 1..10 loop
      update public.comments set body = 'Placeholder A1, edit ' || i
      where id = '00000000-0000-0000-0000-0000000ec001';
    end loop;
  end
  $do$
$$, 'ten edits in a minute are allowed');
select throws_ok(
  $$ update public.comments set body = 'Placeholder A1, edit 11' where id = '00000000-0000-0000-0000-0000000ec001' $$,
  'PT429', null, 'ST-13: the eleventh edit in a minute is rejected');
select throws_ok(
  $$ update public.comments set body = 'See http://a.example https://b.example www.c.example'
     where id = '00000000-0000-0000-0000-0000000ec001' $$,
  '23514', null, 'an edit passes the same link rule');

-- ── Reaction limit (30 a minute) ────────────────────────────────────────────────────────
select tests.authenticate_as('22222222-2222-2222-2222-222222222220');
select lives_ok($$
  do $do$
  begin
    for i in 1..15 loop
      insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-0000000e0001', 'loved');
      delete from public.reactions where work_id = '00000000-0000-0000-0000-0000000e0001' and kind = 'loved';
    end loop;
    for i in 1..15 loop
      insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-0000000e0002', 'beautiful');
      delete from public.reactions where work_id = '00000000-0000-0000-0000-0000000e0002' and kind = 'beautiful';
    end loop;
  end
  $do$
$$, 'thirty reactions in a minute are allowed');
select throws_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-0000000e0001', 'emotional') $$,
  'PT429', null, 'OI-21: toggling a reaction off and on does not escape the limit');
select tests.as_anon();
select results_eq(
  $$ select loved, beautiful from public.work_engagement
     where work_id in ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000e0002')
     order by work_id $$,
  $$ values (0, 0), (0, 0) $$, 'counters stay exact through add and remove');

-- ── Administrator removal is audited ────────────────────────────────────────────────────
select tests.as_owner();
insert into public.comments (id, work_id, user_id, body, status)
values ('00000000-0000-0000-0000-0000000ec002', '00000000-0000-0000-0000-0000000e0001',
        '22222222-2222-2222-2222-222222222220', 'Placeholder B1.', 'approved');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa110', 'aal2');
select results_eq(
  $$ delete from public.comments where id = '00000000-0000-0000-0000-0000000ec002' returning id $$,
  array['00000000-0000-0000-0000-0000000ec002'::uuid], 'the administrator removes a comment');
select results_eq(
  $$ select count(*) from public.audit_log where action = 'comment.removed'
     and entity_id = '00000000-0000-0000-0000-0000000ec002' $$,
  array[1::bigint], 'the removal is written to the audit log');

-- ── Deleting one's own account ──────────────────────────────────────────────────────────
-- Reader A has a public comment (ec001), a reaction and a report; reader B replies to A.
select tests.authenticate_as('11111111-1111-1111-1111-111111111110');
insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-0000000e0002', 'loved');
select tests.as_owner();
insert into public.comments (id, work_id, user_id, body, status)
values ('00000000-0000-0000-0000-0000000ec003', '00000000-0000-0000-0000-0000000e0002',
        '22222222-2222-2222-2222-222222222220', 'Placeholder B2.', 'approved'),
       ('00000000-0000-0000-0000-0000000ec004', '00000000-0000-0000-0000-0000000e0001',
        '22222222-2222-2222-2222-222222222220', 'Placeholder B reply to A.', 'hidden');
update public.comments set parent_id = '00000000-0000-0000-0000-0000000ec001'
where id = '00000000-0000-0000-0000-0000000ec004';
insert into public.comment_reports (comment_id, reporter_id, reason)
values ('00000000-0000-0000-0000-0000000ec003', '11111111-1111-1111-1111-111111111110', 'Placeholder reason');

select tests.as_anon();
select throws_ok($$ select public.delete_own_account() $$, '42501', null,
  'anon cannot delete an account');
select tests.authenticate_as('11111111-1111-1111-1111-111111111110');
select throws_ok($$ select public.delete_own_account() $$, '42501', null,
  'refused without a password sign-in');
select tests.authenticate_as('11111111-1111-1111-1111-111111111110', 'aal1', 600);
select throws_ok($$ select public.delete_own_account() $$, '42501', null,
  'refused when the password sign-in is older than five minutes');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa110', 'aal2', 10);
select throws_ok($$ select public.delete_own_account() $$, '42501', null,
  'administrator accounts cannot be deleted this way');

select tests.authenticate_as('11111111-1111-1111-1111-111111111110', 'aal1', 10);
select lives_ok($$ select public.delete_own_account() $$,
  'a reader who has just signed in with their password deletes their account');

select tests.as_owner();
select is((select count(*) from auth.users where id = '11111111-1111-1111-1111-111111111110'), 0::bigint,
  'the auth user is gone');
select is((select count(*) from public.profiles where id = '11111111-1111-1111-1111-111111111110'), 0::bigint,
  'the profile is gone');
select is((select count(*) from public.comments where user_id = '11111111-1111-1111-1111-111111111110'), 0::bigint,
  'their comments are gone (owner decision 3)');
select is((select count(*) from public.reactions where user_id = '11111111-1111-1111-1111-111111111110'), 0::bigint,
  'their reactions are gone');
select is((select count(*) from public.comment_reports where reporter_id = '11111111-1111-1111-1111-111111111110'), 0::bigint,
  'their reports are gone');
select is((select count(*) from private.rate_events where user_id = '11111111-1111-1111-1111-111111111110'), 0::bigint,
  'their limiter events are gone');
select results_eq(
  $$ select status::text, parent_id is null from public.comments where id = '00000000-0000-0000-0000-0000000ec004' $$,
  $$ values ('hidden'::text, true) $$,
  'another reader''s (hidden) reply survives, detached, and stays hidden');
select results_eq(
  $$ select loved from public.work_engagement where work_id = '00000000-0000-0000-0000-0000000e0002' $$,
  array[0], 'the reaction count drops with the deleted account');
select results_eq(
  $$ select comments from public.work_engagement where work_id = '00000000-0000-0000-0000-0000000e0001' $$,
  array[0], 'the comment count drops with the deleted account');
select is((select count(*) from public.audit_log where action = 'comment.removed'
           and entity_id = '00000000-0000-0000-0000-0000000ec001'), 0::bigint,
  'deleting one''s own account is not logged as a moderation removal');

select * from finish();
rollback;
