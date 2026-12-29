-- Migration 20261230120000: the declared age, and what stays of a conversation when a comment goes.
-- Made-up accounts and texts only.
begin;
select no_plan();
create function pg_temp.id(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-27000000' || lpad(p, 4, '0'))::uuid; $$;
select tests.create_user(pg_temp.id('a'), 'admin-270@example.test', 'Placeholder Admin');
select tests.make_admin(pg_temp.id('a'));
select tests.create_user(pg_temp.id('100' || n), 'reader-270-' || n || '@example.test', 'Placeholder Reader ' || n)
from generate_series(1, 4) n;
select tests.create_work(pg_temp.id('b1'), 'placeholder-threads');
select tests.create_work(pg_temp.id('b2'), 'placeholder-threads-locked');
update public.works set access_level = 'protected' where id = pg_temp.id('b2');
grant usage on schema private to authenticated, anon;

-- ── 1. The declared age ───────────────────────────────────────────────────────────────────
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select pg_temp.id('200' || n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'age-270-' || n || '@example.test', m, now(), now()
from (values (1, '{"display_name":"Placeholder","age_declared":13}'::jsonb), (2, '{"age_declared":"12"}'),
             (3, '{"age_declared":"13; drop"}'), (4, '{}')) v(n, m);
select results_eq($$ select s.age_declared::integer, s.age_declared_at is not null from public.profile_settings s
  where s.user_id in (select pg_temp.id('200' || n) from generate_series(1, 4) n) order by s.user_id $$,
  $$ values (13, true), (null, false), (null, false), (null, false) $$, 'only a declaration that was really made is kept');
select is((select count(*)::integer from public.profile_settings where user_id = pg_temp.id('1001') and age_declared is null), 1,
  'an account without one gets none');
select tests.authenticate_as(pg_temp.id('2001'));
select is((select age_declared::integer from public.profile_settings), 13, 'its reader sees it');
select throws_ok($$ update public.profile_settings set age_declared_at = now() $$, '42501', null, 'and cannot change it');

-- ── 2. A reader's comment goes, replies stay ──────────────────────────────────────────────
select tests.as_owner();
insert into public.comments (id, work_id, user_id, parent_id, body, status, created_at) values
  (pg_temp.id('c1'), pg_temp.id('b1'), pg_temp.id('1001'), null, 'Placeholder secret words', 'approved', now() - interval '3 days'),
  (pg_temp.id('c2'), pg_temp.id('b1'), pg_temp.id('1001'), null, 'Placeholder without replies', 'approved', now() - interval '2 days'),
  (pg_temp.id('c3'), pg_temp.id('b1'), pg_temp.id('1002'), null, 'Placeholder of another', 'approved', now() - interval '1 day'),
  (pg_temp.id('c4'), pg_temp.id('b1'), pg_temp.id('1001'), null, 'Placeholder answered by myself', 'approved', now() - interval '1 day'),
  (pg_temp.id('d1'), pg_temp.id('b1'), pg_temp.id('1002'), pg_temp.id('c1'), 'Placeholder reply of 2', 'approved', now() - interval '2 days'),
  (pg_temp.id('d2'), pg_temp.id('b1'), pg_temp.id('1003'), pg_temp.id('c1'), 'Placeholder reply of 3', 'approved', now() - interval '1 day'),
  (pg_temp.id('d3'), pg_temp.id('b1'), pg_temp.id('1001'), pg_temp.id('c1'), 'Placeholder own reply', 'approved', now()),
  (pg_temp.id('d4'), pg_temp.id('b1'), pg_temp.id('1001'), pg_temp.id('c3'), 'Placeholder reply to another', 'approved', now()),
  (pg_temp.id('d5'), pg_temp.id('b1'), pg_temp.id('1001'), pg_temp.id('c4'), 'Placeholder own answer', 'approved', now());
insert into public.reactions (work_id, user_id, kind) values (pg_temp.id('b1'), pg_temp.id('1001'), 'loved');
delete from auth.users where id = pg_temp.id('1001');
select is((select count(*)::integer from public.comments where user_id = pg_temp.id('1001')), 0, 'the account''s comments and replies are gone');
select is((select count(*)::integer from public.reactions where user_id = pg_temp.id('1001')), 0, 'and its reactions');
select is((select count(*)::integer from public.comments where work_id = pg_temp.id('b1')), 3, 'what others wrote stays');
select is((select count(*)::integer from private.comment_gaps), 1, 'one place, where somebody else had answered');
select tests.as_anon();
select results_eq($$ select parent_id, replies from public.comment_placeholders(pg_temp.id('b1')) $$,
  $$ values (null::uuid, array[pg_temp.id('d1'), pg_temp.id('d2')]) $$, 'a guest sees the place and its replies');
select isnt((select id from public.comment_placeholders(pg_temp.id('b1'))), pg_temp.id('c1'), 'not the number the comment had');
select throws_ok($$ select gap_id from public.comments $$, '42501', null, 'nothing about it in the comment itself');
select throws_ok($$ select * from private.comment_gaps $$, '42501', null, 'and the table is closed');

-- A reply without its comment cannot be answered; an ordinary comment can.
select tests.authenticate_as(pg_temp.id('1004'));
select throws_ok($$ insert into public.comments (work_id, parent_id, body) values (pg_temp.id('b1'), pg_temp.id('d1'), 'Placeholder') $$,
  '23514', null, 'no answer to a reply');
select throws_ok($$ insert into public.comments (work_id, parent_id, body)
  select pg_temp.id('b1'), p.id, 'Placeholder' from public.comment_placeholders(pg_temp.id('b1')) p $$, '23514', null, 'nor to the place');
select lives_ok($$ insert into public.comments (id, work_id, parent_id, body) values (pg_temp.id('d6'), pg_temp.id('b1'), pg_temp.id('c3'), 'Placeholder answer') $$,
  'the others can be answered');

-- A reply under it is hidden, then the last one goes.
select tests.as_owner();
update public.comments set status = 'spam' where id = pg_temp.id('d2');
select tests.as_anon();
select results_eq($$ select replies from public.comment_placeholders(pg_temp.id('b1')) $$, $$ values (array[pg_temp.id('d1')]) $$, 'only replies that can be seen');
select tests.authenticate_as(pg_temp.id('1002'));
delete from public.comments where id = pg_temp.id('d1');
select is((select count(*)::integer from public.comment_placeholders(pg_temp.id('b1'))), 0, 'no place without a reply to be seen');
select tests.as_owner();
delete from auth.users where id = pg_temp.id('1003');
select is((select count(*)::integer from private.comment_gaps), 0, 'and it goes with the last one');

-- The same when a reader deletes one comment and keeps the account.
select tests.authenticate_as(pg_temp.id('1002'));
delete from public.comments where id = pg_temp.id('c3');
select results_eq($$ select replies from public.comment_placeholders(pg_temp.id('b1')) $$, $$ values (array[pg_temp.id('d6')]) $$, 'a deleted comment leaves its place, too');

-- ── 3. Removed by the administrator: the replies go with it ───────────────────────────────
select tests.as_owner();
insert into public.comments (id, work_id, user_id, parent_id, body, status) values
  (pg_temp.id('c5'), pg_temp.id('b1'), pg_temp.id('1002'), null, 'Placeholder to remove', 'approved'),
  (pg_temp.id('d7'), pg_temp.id('b1'), pg_temp.id('1004'), pg_temp.id('c5'), 'Placeholder reply', 'approved'),
  (pg_temp.id('c6'), pg_temp.id('b1'), pg_temp.id('1002'), null, 'Placeholder to delete', 'approved'),
  (pg_temp.id('d8'), pg_temp.id('b1'), pg_temp.id('1004'), pg_temp.id('c6'), 'Placeholder reply 2', 'approved');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select public.moderate_comment(pg_temp.id('c5'), 'remove');
delete from public.comments where id = pg_temp.id('c6');
select tests.as_owner();
select is((select count(*)::integer from public.comments where id in (pg_temp.id('c5'), pg_temp.id('c6'), pg_temp.id('d7'), pg_temp.id('d8'))), 0, 'whichever way');
select is((select count(*)::integer from private.comment_gaps), 1, 'without a place');

-- ── 4. Protected works, and a work that is deleted ────────────────────────────────────────
insert into public.comments (id, work_id, user_id, parent_id, body, status) values
  (pg_temp.id('c7'), pg_temp.id('b2'), pg_temp.id('1002'), null, 'Placeholder protected', 'approved'),
  (pg_temp.id('d9'), pg_temp.id('b2'), pg_temp.id('1004'), pg_temp.id('c7'), 'Placeholder protected reply', 'approved');
delete from public.comments where id = pg_temp.id('c7');
select is((select count(*)::integer from private.comment_gaps where work_id = pg_temp.id('b2')), 1, 'a place in a protected work');
select tests.as_anon();
select is((select count(*)::integer from public.comment_placeholders(pg_temp.id('b2'))), 0, 'not for a guest');
select tests.authenticate_as(pg_temp.id('1004'));
select is((select count(*)::integer from public.comment_placeholders(pg_temp.id('b2'))), 0, 'nor without the key');
select tests.as_owner();
insert into public.comments (id, work_id, user_id, parent_id, body, status) values
  (pg_temp.id('e1'), pg_temp.id('b2'), pg_temp.id('1002'), null, 'Placeholder', 'approved'),
  (pg_temp.id('e2'), pg_temp.id('b2'), pg_temp.id('1004'), pg_temp.id('e1'), 'Placeholder', 'approved');
select lives_ok($$ delete from public.works where id = pg_temp.id('b2') $$, 'a work goes with all of it');
select is((select count(*)::integer from private.comment_gaps where work_id = pg_temp.id('b2')), 0, 'nothing is left of it');
select * from finish();
rollback;
