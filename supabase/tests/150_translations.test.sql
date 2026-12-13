-- Migration 16 · FR-19 translation links: who may link, every rule (self, duplicate, one level,
-- one work per language, Trash), audit content, Trash keeping links, purge clearing them,
-- and the catalogue showing only listed partners. Fabricated users and placeholder works only.
begin;
select no_plan();

-- ── Fixtures (as the owner) ─────────────────────────────────────────────────────────────
select tests.create_user('f9000000-0000-0000-0000-0000000000a1', 'f9-reader@example.test', 'Placeholder F9 Reader');
select tests.create_user('f9000000-0000-0000-0000-0000000000aa', 'f9-admin@example.test');
select tests.make_admin('f9000000-0000-0000-0000-0000000000aa');

-- b1 Nepali original; b2 English; b3 English; b4 mixed draft; b5 English in Trash; b6 Nepali.
select tests.create_work('f9000000-0000-0000-0000-0000000000b1', 'placeholder-f9-original');
select tests.create_work('f9000000-0000-0000-0000-0000000000b2', 'placeholder-f9-english');
select tests.create_work('f9000000-0000-0000-0000-0000000000b3', 'placeholder-f9-english-two');
select tests.create_work('f9000000-0000-0000-0000-0000000000b4', 'placeholder-f9-mixed-draft', 'draft');
select tests.create_work('f9000000-0000-0000-0000-0000000000b5', 'placeholder-f9-trashed', 'draft', now(), true);
select tests.create_work('f9000000-0000-0000-0000-0000000000b6', 'placeholder-f9-nepali-two');
update public.works set lang = 'ne' where id in ('f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000b6');
update public.works set lang = 'mixed' where id = 'f9000000-0000-0000-0000-0000000000b4';

create function tests.f9_group(p_work uuid) returns uuid
language sql security definer as $$ select translation_group from public.works where id = p_work; $$;

-- ── Privileges ──────────────────────────────────────────────────────────────────────────
select ok(not has_column_privilege('authenticated', 'public.works', 'translation_group', 'update')
          and not has_column_privilege('anon', 'public.works', 'translation_group', 'update'),
  'the link column cannot be written through the Data API');
select ok(not has_function_privilege('anon', 'public.link_translation(uuid, uuid)', 'execute')
          and not has_function_privilege('anon', 'public.unlink_translation(uuid)', 'execute'),
  'visitors cannot call the link functions');
select tests.authenticate_as('f9000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000b2') $$,
  '42501', null, 'a reader cannot link works');
select tests.authenticate_as('f9000000-0000-0000-0000-0000000000aa', 'aal1');
select throws_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000b2') $$,
  '42501', null, 'the administrator needs aal2');

-- ── Rules ───────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('f9000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000b1') $$,
  '22023', 'A work cannot be a translation of itself.', 'no self-link');
select throws_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000ff') $$,
  'P0002', 'Work not found.', 'a missing work');
select throws_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000b5') $$,
  '22023', 'Restore the work from Trash before linking it.', 'T2: no new link to a work in Trash');
select throws_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000b6') $$,
  '22023', 'The original or one of its translations is already in this language.', 'a translation is in another language');

select lives_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000b2') $$,
  'an English translation is linked to the Nepali original');
select tests.as_owner();
select is(tests.f9_group('f9000000-0000-0000-0000-0000000000b1'), 'f9000000-0000-0000-0000-0000000000b1'::uuid,
  'the original''s group is its own id');
select is(tests.f9_group('f9000000-0000-0000-0000-0000000000b2'), 'f9000000-0000-0000-0000-0000000000b1'::uuid,
  'the translation''s group is the original');
select is((select meta from public.audit_log where action = 'work.translation_linked'
           and entity_id = 'f9000000-0000-0000-0000-0000000000b2'),
  jsonb_build_object('original_id', 'f9000000-0000-0000-0000-0000000000b1'),
  'the audit entry holds the two ids only');

select tests.authenticate_as('f9000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000b2') $$,
  '23505', 'These works are already linked.', 'no duplicate link');
select throws_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000b3') $$,
  '22023', 'The original or one of its translations is already in this language.', 'one work per language in a group');
select throws_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b2', 'f9000000-0000-0000-0000-0000000000b4') $$,
  '22023', 'That work is itself a translation; link to its original instead.', 'one level: a translation has no translations');
select throws_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b6', 'f9000000-0000-0000-0000-0000000000b1') $$,
  '22023', 'This work is already linked to other works; remove that link first.', 'an original cannot become a translation');
select lives_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000b4') $$,
  'T2: a draft can be linked');

-- ── Readers see listed partners only ────────────────────────────────────────────────────
select tests.as_anon();
select set_eq($$ select id from public.catalogue_works() where translation_group = 'f9000000-0000-0000-0000-0000000000b1' $$,
  array['f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000b2']::uuid[],
  'the catalogue lists the published members only (never the draft)');

-- ── Trash keeps a link; unlinking ───────────────────────────────────────────────────────
select tests.as_owner();
update public.works set deleted_at = now(), status = 'draft' where id = 'f9000000-0000-0000-0000-0000000000b2';
select is(tests.f9_group('f9000000-0000-0000-0000-0000000000b2'), 'f9000000-0000-0000-0000-0000000000b1'::uuid,
  'T2: a work in Trash keeps its link');
select tests.as_anon();
select set_eq($$ select id from public.catalogue_works() where translation_group = 'f9000000-0000-0000-0000-0000000000b1' $$,
  array['f9000000-0000-0000-0000-0000000000b1']::uuid[], 'a partner in Trash is not listed');

select tests.authenticate_as('f9000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.unlink_translation('f9000000-0000-0000-0000-0000000000b1') $$,
  '22023', 'This is the original: remove the link from each translation instead.', 'an original with translations is not unlinked wholesale');
select throws_ok($$ select public.unlink_translation('f9000000-0000-0000-0000-0000000000b3') $$,
  '22023', 'This work is not linked to a translation.', 'unlinking an unlinked work');
select lives_ok($$ select public.unlink_translation('f9000000-0000-0000-0000-0000000000b4') $$, 'the draft is unlinked');
select tests.as_owner();
select is(tests.f9_group('f9000000-0000-0000-0000-0000000000b4'), null, 'the draft has no group');
select is(tests.f9_group('f9000000-0000-0000-0000-0000000000b1'), 'f9000000-0000-0000-0000-0000000000b1'::uuid,
  'the original keeps its group while a translation remains');
select is((select meta from public.audit_log where action = 'work.translation_unlinked'
           and entity_id = 'f9000000-0000-0000-0000-0000000000b4'),
  jsonb_build_object('original_id', 'f9000000-0000-0000-0000-0000000000b1'),
  'the unlink audit entry holds the two ids only');

-- ── Purge clears links, changes nothing else ────────────────────────────────────────────
select tests.as_owner();
select is((select count(*)::integer from public.works where id = 'f9000000-0000-0000-0000-0000000000b1'), 1, 'original present');
delete from public.works where id = 'f9000000-0000-0000-0000-0000000000b2';
select is(tests.f9_group('f9000000-0000-0000-0000-0000000000b1'), null,
  'purging the last translation unlinks the original');
select is((select title from public.works where id = 'f9000000-0000-0000-0000-0000000000b1'),
  'Placeholder placeholder-f9-original', 'the original is otherwise unchanged');

select tests.authenticate_as('f9000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.link_translation('f9000000-0000-0000-0000-0000000000b1', 'f9000000-0000-0000-0000-0000000000b3') $$,
  'linked again');
select tests.as_owner();
delete from public.works where id = 'f9000000-0000-0000-0000-0000000000b1';
select is(tests.f9_group('f9000000-0000-0000-0000-0000000000b3'), null,
  'purging the original unlinks its translations');
select is((select count(*)::integer from public.works where id = 'f9000000-0000-0000-0000-0000000000b3'), 1,
  'the translation itself is kept');

select * from finish();
rollback;
