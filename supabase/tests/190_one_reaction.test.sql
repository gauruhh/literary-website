-- Migration 20261227120000_one_reaction: one reaction per reader and work, kept by the database
-- (owner, 2026-12-27). Fabricated users and placeholder text only. Requests that arrive together
-- need two connections: e2e-auth/engagement.spec.ts sends them to the real database.
begin;
select no_plan();

select tests.create_user('11111111-1111-1111-1111-111111111190', 'reader-190a@example.test', 'Placeholder Reader A');
select tests.create_user('22222222-2222-2222-2222-222222222190', 'reader-190b@example.test', 'Placeholder Reader B');
select tests.create_work('00000000-0000-0000-0000-00000000f191', 'placeholder-one-reaction');
select tests.create_work('00000000-0000-0000-0000-00000000f192', 'placeholder-one-reaction-two');
select tests.create_work('00000000-0000-0000-0000-00000000f193', 'placeholder-one-reaction-draft', 'draft');

-- From before the rule: one reader with several reactions, on two works; the other with one.
insert into public.reactions (work_id, user_id, kind) values
  ('00000000-0000-0000-0000-00000000f191', '11111111-1111-1111-1111-111111111190', 'loved'),
  ('00000000-0000-0000-0000-00000000f191', '11111111-1111-1111-1111-111111111190', 'beautiful'),
  ('00000000-0000-0000-0000-00000000f192', '11111111-1111-1111-1111-111111111190', 'loved'),
  ('00000000-0000-0000-0000-00000000f192', '11111111-1111-1111-1111-111111111190', 'emotional'),
  ('00000000-0000-0000-0000-00000000f191', '22222222-2222-2222-2222-222222222190', 'loved');

select is((select count(*)::integer from public.reactions
           where user_id = '11111111-1111-1111-1111-111111111190'),
  4, 'rows from before the rule stay until their reader reacts again');

-- ── A new reaction replaces the reader's earlier ones on that work only ──────────────────
select tests.authenticate_as('11111111-1111-1111-1111-111111111190');
select lives_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-00000000f191', 'thought_provoking') $$,
  'a reader reacts again');
select results_eq(
  $$ select kind::text from public.reactions where work_id = '00000000-0000-0000-0000-00000000f191' $$,
  array['thought_provoking'], 'only the new reaction is left on that work');
select results_eq(
  $$ select kind::text from public.reactions where work_id = '00000000-0000-0000-0000-00000000f192' order by 1 $$,
  array['emotional', 'loved'], 'their reactions to another work are untouched');

select tests.as_owner();
select results_eq(
  $$ select kind::text from public.reactions
     where work_id = '00000000-0000-0000-0000-00000000f191'
       and user_id = '22222222-2222-2222-2222-222222222190' $$,
  array['loved'], 'another reader''s reaction is untouched');
select results_eq(
  $$ select loved, heartbreaking, thought_provoking, beautiful, emotional
     from public.work_engagement where work_id = '00000000-0000-0000-0000-00000000f191' $$,
  $$ values (1, 0, 1, 0, 0) $$, 'the totals follow the replacement');

-- ── A refused insert leaves the earlier reaction in place ────────────────────────────────
select tests.authenticate_as('11111111-1111-1111-1111-111111111190');
select throws_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-00000000f192', 'loved') $$,
  '23505', null, 'the same reaction again is refused');
select results_eq(
  $$ select kind::text from public.reactions where work_id = '00000000-0000-0000-0000-00000000f192' order by 1 $$,
  array['emotional', 'loved'], 'and removes nothing');
select throws_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-00000000f193', 'loved') $$,
  '42501', null, 'an unpublished work cannot be reacted to');
select tests.as_owner();
insert into private.rate_events (user_id, action)
  select '11111111-1111-1111-1111-111111111190', 'reaction' from generate_series(1, 30);
select tests.authenticate_as('11111111-1111-1111-1111-111111111190');
select throws_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-00000000f191', 'loved') $$,
  'PT429', null, 'the limit still applies');
select results_eq(
  $$ select kind::text from public.reactions where work_id = '00000000-0000-0000-0000-00000000f191' $$,
  array['thought_provoking'], 'and the earlier reaction is still there');

-- ── Nothing was opened ───────────────────────────────────────────────────────────────────
select ok(not has_table_privilege('authenticated', 'public.reactions', 'update'),
  'readers cannot update reactions');
select ok(not has_column_privilege('authenticated', 'public.reactions', 'user_id', 'insert'),
  'readers cannot name another reader');
select is(
  (select prosecdef from pg_proc where oid = 'private.reactions_before_insert()'::regprocedure),
  false, 'the trigger runs with the reader''s own rights');

select tests.as_anon();
select throws_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-00000000f191', 'loved') $$,
  '42501', null, 'visitors cannot react');

select * from finish();
rollback;
