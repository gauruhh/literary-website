-- Migration 20261227130000_reaction_names: who reacted, for signed-in readers with access only;
-- earlier reactions stay without a name (owner, 2026-12-27). Fabricated users and text only.
begin;
select no_plan();

select tests.create_user('11111111-1111-1111-1111-111111112000', 'reader-200a@example.test', 'Placeholder Reader A');
select tests.create_user('22222222-2222-2222-2222-222222222000', 'reader-200b@example.test', 'Placeholder Reader B');
select tests.create_user('33333333-3333-3333-3333-333333332000', 'reader-200c@example.test', 'Placeholder Reader C');
select tests.create_work('00000000-0000-0000-0000-00000000f201', 'placeholder-names');
select tests.create_work('00000000-0000-0000-0000-00000000f202', 'placeholder-names-protected');
select tests.create_work('00000000-0000-0000-0000-00000000f203', 'placeholder-names-draft', 'draft');
update public.works set access_level = 'protected' where id = '00000000-0000-0000-0000-00000000f202';
update public.profiles set avatar_path = id || '/avatar.webp'
  where id = '22222222-2222-2222-2222-222222222000';

-- A: from before names were shown. B and C: since. C reacted last.
insert into public.reactions (work_id, user_id, kind, created_at, shown_as) values
  ('00000000-0000-0000-0000-00000000f201', '11111111-1111-1111-1111-111111112000', 'loved', now() - interval '3 days', null);
insert into public.reactions (work_id, user_id, kind, created_at) values
  ('00000000-0000-0000-0000-00000000f201', '22222222-2222-2222-2222-222222222000', 'loved', now() - interval '2 days'),
  ('00000000-0000-0000-0000-00000000f201', '33333333-3333-3333-3333-333333332000', 'beautiful', now() - interval '1 day'),
  ('00000000-0000-0000-0000-00000000f202', '22222222-2222-2222-2222-222222222000', 'loved', now()),
  ('00000000-0000-0000-0000-00000000f203', '22222222-2222-2222-2222-222222222000', 'loved', now());
select set_config('tests.named_b', shown_as::text, true) from public.reactions
  where work_id = '00000000-0000-0000-0000-00000000f201' and user_id = '22222222-2222-2222-2222-222222222000';
select set_config('tests.named_c', shown_as::text, true) from public.reactions
  where work_id = '00000000-0000-0000-0000-00000000f201' and user_id = '33333333-3333-3333-3333-333333332000';
select set_config('tests.named_locked', shown_as::text, true) from public.reactions
  where work_id = '00000000-0000-0000-0000-00000000f202';

-- ── A signed-in reader: names, a picture or not, the reaction; newest first ──────────────
select tests.authenticate_as('11111111-1111-1111-1111-111111112000');
select results_eq(
  $$ select display_name, has_picture, kind::text from public.work_reactions('00000000-0000-0000-0000-00000000f201') $$,
  $$ values ('Placeholder Reader C', false, 'beautiful'), ('Placeholder Reader B', true, 'loved') $$,
  'a signed-in reader sees who reacted, but nobody from before names were shown');
select results_eq(
  $$ select display_name from public.work_reactions('00000000-0000-0000-0000-00000000f201', 'loved') $$,
  array['Placeholder Reader B'], 'one kind only');
select results_eq(
  $$ select display_name from public.work_reactions('00000000-0000-0000-0000-00000000f201', null,
       array[current_setting('tests.named_c')::uuid]) $$,
  array['Placeholder Reader B'], 'the next page goes on after the page before');
select is_empty(
  $$ select 1 from public.work_reactions('00000000-0000-0000-0000-00000000f201', null,
       array['99999999-9999-9999-9999-999999999999'::uuid]) $$,
  'an unknown place gives nothing');
select is(
  public.reaction_picture(current_setting('tests.named_b')::uuid),
  '22222222-2222-2222-2222-222222222000/avatar.webp', 'the picture is found by the reaction');
select results_eq(
  $$ select count(*)::integer from public.reactions where work_id = '00000000-0000-0000-0000-00000000f201' $$,
  array[1], 'the table itself still gives a reader only their own row');
select is_empty(
  $$ select 1 from public.profiles where id = '22222222-2222-2222-2222-222222222000' $$,
  'and reacting opens nobody''s profile row');

-- ── Protected and unpublished works ──────────────────────────────────────────────────────
select is_empty(
  $$ select 1 from public.work_reactions('00000000-0000-0000-0000-00000000f202') $$,
  'without access a protected work names nobody');
select is(public.reaction_picture(current_setting('tests.named_locked')::uuid), null::text,
  'nor gives a picture');
select is_empty(
  $$ select 1 from public.work_reactions('00000000-0000-0000-0000-00000000f203') $$,
  'an unpublished work names nobody');
select tests.as_owner();
insert into private.work_access_keys (work_id, key_hash, key_version)
  values ('00000000-0000-0000-0000-00000000f202', extensions.crypt('Bd3-clay-window-27', extensions.gen_salt('bf', 4)), 1);
insert into private.work_access_grants (user_id, work_id, key_version)
  values ('11111111-1111-1111-1111-111111112000', '00000000-0000-0000-0000-00000000f202', 1);
select tests.authenticate_as('11111111-1111-1111-1111-111111112000');
select results_eq(
  $$ select display_name from public.work_reactions('00000000-0000-0000-0000-00000000f202') $$,
  array['Placeholder Reader B'], 'with access the names are there');
select tests.as_owner();
update private.work_access_keys set key_version = 2 where work_id = '00000000-0000-0000-0000-00000000f202';
select tests.authenticate_as('11111111-1111-1111-1111-111111112000');
select is_empty(
  $$ select 1 from public.work_reactions('00000000-0000-0000-0000-00000000f202') $$,
  'and gone at once when the access ends');

-- ── A new reaction gets a number of its own; nobody chooses it ───────────────────────────
select lives_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-00000000f201', 'emotional') $$,
  'the reader from before reacts again');
select results_eq(
  $$ select display_name from public.work_reactions('00000000-0000-0000-0000-00000000f201', 'emotional') $$,
  array['Placeholder Reader A'], 'and is named from then on');
select ok(not has_column_privilege('authenticated', 'public.reactions', 'shown_as', 'insert'),
  'readers cannot choose the number');
select ok(not has_any_column_privilege('authenticated', 'public.reactions', 'update'),
  'readers cannot change reactions');

-- ── Pages of 20, never more ──────────────────────────────────────────────────────────────
select tests.as_owner();
select tests.create_work('00000000-0000-0000-0000-00000000f204', 'placeholder-names-many');
select tests.create_user(('44444444-4444-4444-4444-' || lpad(n::text, 12, '0'))::uuid,
  'reader-200-' || n || '@example.test', 'Placeholder Many ' || n) from generate_series(1, 25) n;
insert into public.reactions (work_id, user_id, kind, created_at)
  select '00000000-0000-0000-0000-00000000f204', ('44444444-4444-4444-4444-' || lpad(n::text, 12, '0'))::uuid,
         'loved', now() from generate_series(1, 25) n;
select tests.authenticate_as('11111111-1111-1111-1111-111111112000');
select set_config('tests.page', string_agg(page.ref::text, ','), true)
  from (select ref from public.work_reactions('00000000-0000-0000-0000-00000000f204') limit 20) page;
select is((select count(*)::integer from public.work_reactions('00000000-0000-0000-0000-00000000f204')),
  21, 'at most 21 rows: a page, and whether there is another');
select is(
  (select count(*)::integer from public.work_reactions('00000000-0000-0000-0000-00000000f204', null,
     string_to_array(current_setting('tests.page'), ',')::uuid[]) more
   where more.ref <> all (string_to_array(current_setting('tests.page'), ',')::uuid[])),
  5, 'the second page has the other five, also with equal times, and repeats nobody');

-- ── Visitors ─────────────────────────────────────────────────────────────────────────────
select tests.as_anon();
select throws_ok($$ select * from public.work_reactions('00000000-0000-0000-0000-00000000f201') $$,
  '42501', null, 'visitors cannot list who reacted');
select throws_ok($$ select public.reaction_picture('99999999-9999-9999-9999-999999999999') $$,
  '42501', null, 'nor ask for a picture');
select results_eq(
  $$ select loved + beautiful + emotional from public.work_engagement where work_id = '00000000-0000-0000-0000-00000000f201' $$,
  array[3], 'they see the totals');

select * from finish();
rollback;
