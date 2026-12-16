-- Migration 17 (Phase 7 P7-4, D3): the author's home favourites, set only through
-- public.set_featured_works. Positive and negative cases. Fabricated placeholder data only.
begin;
select no_plan();

select tests.create_user('11111111-1111-1111-1111-111111111170', 'reader170@example.test');
select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa170', 'admin170@example.test');
select tests.make_admin('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa170');

-- ── Fixtures (as the owner) ─────────────────────────────────────────────────────────────
select tests.create_work('00000000-0000-0000-0000-00000000f171', 'placeholder-fav-1');
select tests.create_work('00000000-0000-0000-0000-00000000f172', 'placeholder-fav-2');
select tests.create_work('00000000-0000-0000-0000-00000000f173', 'placeholder-fav-3');
select tests.create_work('00000000-0000-0000-0000-00000000f174', 'placeholder-fav-4');
select tests.create_work('00000000-0000-0000-0000-00000000f175', 'placeholder-fav-draft', 'draft');
select tests.create_work('00000000-0000-0000-0000-00000000f176', 'placeholder-fav-scheduled', 'scheduled');
select tests.create_work('00000000-0000-0000-0000-00000000f177', 'placeholder-fav-trash', 'published', now(), true);
select tests.create_work('00000000-0000-0000-0000-00000000f178', 'placeholder-fav-later', 'published', now() + interval '1 day');
-- Q4: a protected published work may be a favourite.
update public.works set access_level = 'protected' where id = '00000000-0000-0000-0000-00000000f174';


-- ── Privileges ──────────────────────────────────────────────────────────────────────────
select ok(
  not has_function_privilege('anon', 'public.set_featured_works(uuid[])', 'execute')
  and not has_function_privilege('anon', 'private.set_featured_works_apply(uuid[])', 'execute'),
  'visitors cannot call the favourites functions');
select ok(
  not (select prosecdef from pg_proc where oid = 'public.set_featured_works(uuid[])'::regprocedure)
  and (select prosecdef from pg_proc where oid = 'private.set_featured_works_apply(uuid[])'::regprocedure),
  'invoker wrapper in public, definer helper in private');
select ok(
  not has_column_privilege('authenticated', 'public.works', 'featured_rank', 'update')
  and not has_column_privilege('anon', 'public.works', 'featured_rank', 'update'),
  'the column itself stays unwritable (only through the audited function)');

-- ── Refused callers: nothing changes ────────────────────────────────────────────────────
select tests.as_anon();
select throws_ok(
  $$ select public.set_featured_works(array['00000000-0000-0000-0000-00000000f171']::uuid[]) $$,
  '42501', null, 'anon is refused');
select tests.authenticate_as('11111111-1111-1111-1111-111111111170', 'aal2');
select throws_ok(
  $$ select public.set_featured_works(array['00000000-0000-0000-0000-00000000f171']::uuid[]) $$,
  '42501', null, 'a reader is refused');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa170', 'aal1');
select throws_ok(
  $$ select public.set_featured_works(array['00000000-0000-0000-0000-00000000f171']::uuid[]) $$,
  '42501', null, 'the administrator without MFA (aal1) is refused');
select throws_ok(
  $$ update public.works set featured_rank = 1 where id = '00000000-0000-0000-0000-00000000f171' $$,
  '42501', null, 'the direct update stays refused');
select tests.as_owner();
select is_empty(
  $$ select id from public.works where featured_rank is not null $$,
  'no rank was set by a refused call');

-- ── The aal2 administrator ──────────────────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa170', 'aal2');
select is(
  public.set_featured_works(array[
    '00000000-0000-0000-0000-00000000f173',
    '00000000-0000-0000-0000-00000000f171',
    '00000000-0000-0000-0000-00000000f174']::uuid[]),
  3, 'sets three favourites, a protected work among them');
select results_eq(
  $$ select id from public.catalogue_works() where featured_rank is not null order by featured_rank $$,
  $$ values ('00000000-0000-0000-0000-00000000f173'::uuid), ('00000000-0000-0000-0000-00000000f171'::uuid),
            ('00000000-0000-0000-0000-00000000f174'::uuid) $$,
  'the catalogue returns them in the chosen order');

-- Each refusal leaves the ranks exactly as they were.
create temporary table ranks_set on commit drop as
  select id, featured_rank from public.works where featured_rank is not null;
select throws_ok(
  $$ select public.set_featured_works(array[
       '00000000-0000-0000-0000-00000000f171', '00000000-0000-0000-0000-00000000f172',
       '00000000-0000-0000-0000-00000000f173', '00000000-0000-0000-0000-00000000f174']::uuid[]) $$,
  '22023', 'At most three favourites.', 'four are refused');
select throws_ok(
  $$ select public.set_featured_works(array[
       '00000000-0000-0000-0000-00000000f171', '00000000-0000-0000-0000-00000000f171']::uuid[]) $$,
  '22023', 'A work can be a favourite only once.', 'a duplicate is refused');
select throws_ok(
  $$ select public.set_featured_works(array['00000000-0000-0000-0000-00000000f171', null]::uuid[]) $$,
  '22023', 'A favourite is missing.', 'a null is refused');
select throws_ok(
  $$ select public.set_featured_works(null) $$,
  '22023', null, 'a missing list is refused');
select throws_ok(
  $$ select public.set_featured_works(array[array['00000000-0000-0000-0000-00000000f171'::uuid]]) $$,
  '22023', null, 'a nested list is refused');
select throws_ok(
  $$ select public.set_featured_works(array['00000000-0000-0000-0000-00000000f175']::uuid[]) $$,
  '22023', 'Only published works can be favourites.', 'a draft is refused');
select throws_ok(
  $$ select public.set_featured_works(array['00000000-0000-0000-0000-00000000f176']::uuid[]) $$,
  '22023', 'Only published works can be favourites.', 'a scheduled work is refused');
select throws_ok(
  $$ select public.set_featured_works(array['00000000-0000-0000-0000-00000000f177']::uuid[]) $$,
  '22023', 'Only published works can be favourites.', 'a work in Trash is refused');
select throws_ok(
  $$ select public.set_featured_works(array['00000000-0000-0000-0000-00000000f178']::uuid[]) $$,
  '22023', 'Only published works can be favourites.', 'a work not yet released is refused');
select throws_ok(
  $$ select public.set_featured_works(array[
       '00000000-0000-0000-0000-00000000f172', '00000000-0000-0000-0000-0000000ffff0']::uuid[]) $$,
  '22023', 'Only published works can be favourites.', 'an unknown work is refused, with the valid one');
select set_eq(
  $$ select id, featured_rank from public.works where featured_rank is not null $$,
  $$ select id, featured_rank from ranks_set $$,
  'no refusal changed any rank');

-- Reorder (ranks move between works in one statement), then remove one.
select is(
  public.set_featured_works(array[
    '00000000-0000-0000-0000-00000000f171',
    '00000000-0000-0000-0000-00000000f173',
    '00000000-0000-0000-0000-00000000f174']::uuid[]),
  3, 'reorders');
select results_eq(
  $$ select id::text || ':' || featured_rank from public.works where featured_rank is not null order by featured_rank $$,
  $$ values ('00000000-0000-0000-0000-00000000f171:1'), ('00000000-0000-0000-0000-00000000f173:2'),
            ('00000000-0000-0000-0000-00000000f174:3') $$,
  'the new order is stored');
select is(
  public.set_featured_works(array[
    '00000000-0000-0000-0000-00000000f173', '00000000-0000-0000-0000-00000000f172']::uuid[]),
  2, 'replaces and shortens the list');
select results_eq(
  $$ select id::text || ':' || featured_rank from public.works where featured_rank is not null order by featured_rank $$,
  $$ values ('00000000-0000-0000-0000-00000000f173:1'), ('00000000-0000-0000-0000-00000000f172:2') $$,
  'former favourites are cleared, the chosen ones ranked 1…n');

-- ── Audit: one row per changed work, identifiers and values only ────────────────────────
select tests.as_owner();
select results_eq(
  $$ select meta from public.audit_log
     where action = 'work.settings_changed' and entity_id = '00000000-0000-0000-0000-00000000f174'
     order by id $$,
  $$ values ('{"featured_rank": {"from": null, "to": 3}}'::jsonb),
            ('{"featured_rank": {"from": 3, "to": null}}'::jsonb) $$,
  'each change is audited once per work');
select is(
  (select actor_id from public.audit_log where action = 'work.settings_changed'
     and entity_id = '00000000-0000-0000-0000-00000000f172' order by id desc limit 1),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa170'::uuid, 'the audit row names the administrator');

-- ── Leaving the catalogue clears the rank ───────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa170', 'aal2');
select lives_ok($$ select public.unpublish_work('00000000-0000-0000-0000-00000000f172') $$,
  'unpublishes a favourite');
select is(
  (select featured_rank from public.works where id = '00000000-0000-0000-0000-00000000f172'),
  null, 'an unpublished work is no longer a favourite');
select lives_ok($$ select public.trash_work('00000000-0000-0000-0000-00000000f173') $$,
  'moves a favourite to Trash');
select is(
  (select featured_rank from public.works where id = '00000000-0000-0000-0000-00000000f173'),
  null, 'a work in Trash is no longer a favourite');
select is_empty(
  $$ select id from public.catalogue_works() where featured_rank is not null $$,
  'the catalogue lists no favourite');

-- An empty list clears the selection.
select is(public.set_featured_works(array['00000000-0000-0000-0000-00000000f171']::uuid[]), 1,
  'sets one favourite');
select is(public.set_featured_works('{}'::uuid[]), 0, 'an empty list clears the selection');
select is_empty($$ select id from public.works where featured_rank is not null $$, 'none left');

-- ── Two works can never share a rank (the constraint, checked at commit) ────────────────
select tests.as_owner();
update public.works set featured_rank = 1 where id in (
  '00000000-0000-0000-0000-00000000f171', '00000000-0000-0000-0000-00000000f174');
select throws_ok($$ set constraints public.works_featured_rank_distinct immediate $$,
  '23P01', null, 'a duplicate rank is refused');

select * from finish();
rollback;
