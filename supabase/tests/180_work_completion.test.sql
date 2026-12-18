-- Migration 18 (Phase 7 P7-5, D5): a chaptered work's completion status, set only through
-- public.set_work_completion. Positive and negative cases. Fabricated placeholder data only.
begin;
select no_plan();

select tests.create_user('11111111-1111-1111-1111-111111111180', 'reader180@example.test');
select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa180', 'admin180@example.test');
select tests.make_admin('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa180');

-- ── Fixtures (as the owner) ─────────────────────────────────────────────────────────────
select tests.create_work('00000000-0000-0000-0000-00000000d181', 'placeholder-done-story');
select tests.create_work('00000000-0000-0000-0000-00000000d182', 'placeholder-done-manga');
select tests.create_work('00000000-0000-0000-0000-00000000d183', 'placeholder-done-poem');
select tests.create_work('00000000-0000-0000-0000-00000000d184', 'placeholder-done-trash', 'published', now(), true);
select tests.create_work('00000000-0000-0000-0000-00000000d185', 'placeholder-done-protected');
select tests.create_work('00000000-0000-0000-0000-00000000d186', 'placeholder-done-draft', 'draft');
update public.works set kind = 'story' where id in (
  '00000000-0000-0000-0000-00000000d181', '00000000-0000-0000-0000-00000000d184',
  '00000000-0000-0000-0000-00000000d185', '00000000-0000-0000-0000-00000000d186');
update public.works set kind = 'manga' where id = '00000000-0000-0000-0000-00000000d182';
-- Q7: a protected work shows its status, like its title.
update public.works set access_level = 'protected' where id = '00000000-0000-0000-0000-00000000d185';

-- ── Defaults and privileges ─────────────────────────────────────────────────────────────
select is_empty($$ select id from public.works where completion is not null $$,
  'every work starts with no status (never set automatically)');
select ok(
  not has_function_privilege('anon', 'public.set_work_completion(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'private.set_work_completion_apply(uuid, text)', 'execute'),
  'visitors cannot call the completion functions');
select ok(
  not (select prosecdef from pg_proc where oid = 'public.set_work_completion(uuid, text)'::regprocedure)
  and (select prosecdef from pg_proc where oid = 'private.set_work_completion_apply(uuid, text)'::regprocedure),
  'invoker wrapper in public, definer helper in private');
select ok(
  not has_column_privilege('authenticated', 'public.works', 'completion', 'update')
  and not has_column_privilege('anon', 'public.works', 'completion', 'update')
  and not has_column_privilege('authenticated', 'public.works', 'completion', 'insert'),
  'the column itself stays unwritable (only through the audited function)');
select ok(
  has_function_privilege('anon', 'public.catalogue_works(uuid[], text[])', 'execute')
  and not (select prosecdef from pg_proc where oid = 'public.catalogue_works(uuid[], text[])'::regprocedure),
  'the recreated catalogue read keeps its grant and stays SECURITY INVOKER');
select ok(
  has_function_privilege('anon', 'private.catalogue_works(uuid[], text[])', 'execute')
  and (select prosecdef from pg_proc where oid = 'private.catalogue_works(uuid[], text[])'::regprocedure),
  'the private catalogue helper keeps the grant of migration 14 and stays SECURITY DEFINER');

-- ── Refused callers: nothing changes ────────────────────────────────────────────────────
select tests.as_anon();
select throws_ok(
  $$ select public.set_work_completion('00000000-0000-0000-0000-00000000d181', 'complete') $$,
  '42501', null, 'anon is refused');
select tests.authenticate_as('11111111-1111-1111-1111-111111111180', 'aal2');
select throws_ok(
  $$ select public.set_work_completion('00000000-0000-0000-0000-00000000d181', 'complete') $$,
  '42501', null, 'a reader is refused');
select throws_ok(
  $$ select private.set_work_completion_apply('00000000-0000-0000-0000-00000000d181', 'complete') $$,
  '42501', null, 'a reader calling the helper directly is refused');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa180', 'aal1');
select throws_ok(
  $$ select public.set_work_completion('00000000-0000-0000-0000-00000000d181', 'complete') $$,
  '42501', null, 'the administrator without MFA (aal1) is refused');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa180', 'aal2');
select throws_ok(
  $$ update public.works set completion = 'complete' where id = '00000000-0000-0000-0000-00000000d181' $$,
  '42501', null, 'the direct update stays refused, even for the aal2 administrator');
select throws_ok(
  $$ select public.set_work_completion('00000000-0000-0000-0000-00000000d183', 'complete') $$,
  '22023', null, 'a poem has no completion status');
select throws_ok(
  $$ select public.set_work_completion('00000000-0000-0000-0000-00000000d181', 'finished') $$,
  '22023', null, 'an unknown value is refused');
select throws_ok(
  $$ select public.set_work_completion('00000000-0000-0000-0000-00000000d181', null) $$,
  '22023', null, 'a missing value is refused');
select throws_ok(
  $$ select public.set_work_completion('00000000-0000-0000-0000-00000000d184', 'complete') $$,
  'P0002', null, 'a work in Trash is refused');
select throws_ok(
  $$ select public.set_work_completion('00000000-0000-0000-0000-00000000dfff', 'complete') $$,
  'P0002', null, 'an unknown work is refused');
select tests.as_owner();
select is_empty($$ select id from public.works where completion is not null $$,
  'no status was set by a refused call');
select throws_ok(
  $$ update public.works set completion = 'complete' where id = '00000000-0000-0000-0000-00000000d183' $$,
  '23514', null, 'even the owner cannot give a poem a status (constraint)');
select throws_ok(
  $$ update public.works set completion = 'done' where id = '00000000-0000-0000-0000-00000000d181' $$,
  '23514', null, 'only ongoing or complete can be stored (constraint)');

-- ── The aal2 administrator ──────────────────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa180', 'aal2');
select is(public.set_work_completion('00000000-0000-0000-0000-00000000d181', 'ongoing'),
  'placeholder-done-story', 'marks a story ongoing (returns its slug)');
select is(public.set_work_completion('00000000-0000-0000-0000-00000000d181', 'complete'),
  'placeholder-done-story', 'then complete');
select is(public.set_work_completion('00000000-0000-0000-0000-00000000d182', 'complete'),
  'placeholder-done-manga', 'marks a manga work complete');
select is(public.set_work_completion('00000000-0000-0000-0000-00000000d185', 'ongoing'),
  'placeholder-done-protected', 'marks a protected story ongoing');
select is(public.set_work_completion('00000000-0000-0000-0000-00000000d186', 'ongoing'),
  'placeholder-done-draft', 'a draft may be given its status before publication');

-- ── What visitors see ───────────────────────────────────────────────────────────────────
select tests.as_anon();
select results_eq(
  $$ select slug || ':' || coalesce(completion, '-') from public.catalogue_works(
       array['00000000-0000-0000-0000-00000000d181', '00000000-0000-0000-0000-00000000d182',
             '00000000-0000-0000-0000-00000000d183', '00000000-0000-0000-0000-00000000d185']::uuid[])
     order by slug $$,
  $$ values ('placeholder-done-manga:complete'), ('placeholder-done-poem:-'),
            ('placeholder-done-protected:ongoing'), ('placeholder-done-story:complete') $$,
  'the catalogue returns the status of listed works, protected ones included (Q7)');
select ok(exists (select 1 from public.catalogue_works() c
                  where c.id = '00000000-0000-0000-0000-00000000d185'
                    and c.opening_doc is null and c.chapter_count is null),
  'a protected work still has no text or chapter information in the catalogue');
select is_empty(
  $$ select id from public.catalogue_works() where id = '00000000-0000-0000-0000-00000000d186' $$,
  'a draft with a status is still not listed');

-- ── Clearing, and the audit (identifiers and values only) ───────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa180', 'aal2');
select is(public.set_work_completion('00000000-0000-0000-0000-00000000d181', 'unset'),
  'placeholder-done-story', 'unset clears the status');
select tests.as_owner();
select is((select completion from public.works where id = '00000000-0000-0000-0000-00000000d181'),
  null, 'the status is cleared');
select results_eq(
  $$ select meta from public.audit_log
     where action = 'work.settings_changed' and entity_id = '00000000-0000-0000-0000-00000000d181'
     order by id $$,
  $$ values ('{"completion": {"from": null, "to": "ongoing"}}'::jsonb),
            ('{"completion": {"from": "ongoing", "to": "complete"}}'::jsonb),
            ('{"completion": {"from": "complete", "to": null}}'::jsonb) $$,
  'each change is audited once, with the values only');
select is(
  (select actor_id from public.audit_log where action = 'work.settings_changed'
     and entity_id = '00000000-0000-0000-0000-00000000d182' order by id desc limit 1),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa180'::uuid, 'the audit row names the administrator');

-- The same value again changes nothing and adds no audit row.
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa180', 'aal2');
select lives_ok($$ select public.set_work_completion('00000000-0000-0000-0000-00000000d182', 'complete') $$,
  'setting the same status again is accepted');
select tests.as_owner();
select is(
  (select count(*)::integer from public.audit_log where action = 'work.settings_changed'
     and entity_id = '00000000-0000-0000-0000-00000000d182'),
  1, 'an unchanged status adds no audit row');

-- Migration 17's featured_rank stays audited after the redefinition.
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa180', 'aal2');
select is(public.set_featured_works(array['00000000-0000-0000-0000-00000000d183']::uuid[]), 1,
  'sets one favourite');
select tests.as_owner();
select results_eq(
  $$ select meta from public.audit_log
     where action = 'work.settings_changed' and entity_id = '00000000-0000-0000-0000-00000000d183' $$,
  $$ values ('{"featured_rank": {"from": null, "to": 1}}'::jsonb) $$,
  'favourites are still audited (migration 17 unchanged)');

select * from finish();
rollback;
