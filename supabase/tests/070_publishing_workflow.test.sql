-- Phase 3 M4: version-checked publishing, chapters, Trash and permanent deletion, collections
-- and reordering, audit. Positive and negative cases for every new function and policy.
-- All text is labelled placeholder (CLAUDE.md rule 1).
begin;
select no_plan();

select tests.create_user('11111111-1111-1111-1111-111111111170', 'reader70@example.test');
select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'admin70@example.test');
select tests.make_admin('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070');

-- P: a draft poem. T: a published poem, P's translation. S: a story with chapters (blank intro).
select tests.create_work('00000000-0000-0000-0000-00000000f071', 'placeholder-m4-poem', 'draft');
select tests.create_work('00000000-0000-0000-0000-00000000f073', 'placeholder-m4-translation');
insert into public.works (id, kind, slug, lang)
values ('00000000-0000-0000-0000-00000000f072', 'story', 'placeholder-m4-story', 'ne');
insert into public.work_drafts (work_id, title)
values ('00000000-0000-0000-0000-00000000f072', 'नमुना कथा (placeholder)');

-- Shared media and a shared translation group: permanent deletion must leave both alone.
insert into public.media (id, kind, private_path, public_path, mime, bytes, sha256)
values ('00000000-0000-0000-0000-00000000c071', 'image',
        'originals/00000000-0000-0000-0000-00000000c071.png', null, 'image/png', 10, repeat('d', 64));
update public.works set cover_media_id = '00000000-0000-0000-0000-00000000c071',
  translation_group = '00000000-0000-0000-0000-00000000e071'
where id in ('00000000-0000-0000-0000-00000000f071', '00000000-0000-0000-0000-00000000f073');
update public.works set cover_media_id = '00000000-0000-0000-0000-00000000c071'
where id = '00000000-0000-0000-0000-00000000f072';

insert into public.collections (id, kind, slug, lang, title, status, published_at)
values
  ('00000000-0000-0000-0000-00000000d071', 'series', 'placeholder-m4-series', 'ne',
   'नमुना शृङ्खला (placeholder)', 'published', now()),
  ('00000000-0000-0000-0000-00000000d072', 'collection', 'placeholder-m4-hidden', 'en',
   'Placeholder hidden collection', 'draft', null),
  ('00000000-0000-0000-0000-00000000d073', 'collection', 'placeholder-m4-order', 'en',
   'Placeholder ordering collection', 'draft', null);

create temporary table verse_doc as
select jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
  jsonb_build_object('type', 'verse', 'content', jsonb_build_array(
    jsonb_build_object('type', 'text',
      'text', E'नमुना पङ्क्ति १ ।\n    नमुना पङ्क्ति २ (placeholder) ॥\n\n\tनमुना पङ्क्ति ३  ')))))
  as doc;
grant select on verse_doc to authenticated, anon;

-- ── Who may call ────────────────────────────────────────────────────────────────────────
select hasnt_function('public', 'publish_work', array['uuid'],
  'the unchecked publish_work(uuid) is gone');
select hasnt_function('public', 'publish_section', array['uuid'],
  'the unchecked publish_section(uuid) is gone');
select ok(
  not has_function_privilege('anon', 'public.publish_work(uuid, integer)', 'execute')
  and not has_function_privilege('anon', 'public.purge_work(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.create_section(uuid, text, text)', 'execute'),
  'anon cannot execute the publishing functions');

select tests.authenticate_as('11111111-1111-1111-1111-111111111170', 'aal2');
select throws_ok($$ select public.create_work('poem', 'en', 'reader-work', 'Placeholder') $$,
  '42501', null, 'a reader cannot create a work');
select throws_ok($$ select public.publish_work('00000000-0000-0000-0000-00000000f071', 1) $$,
  '42501', null, 'a reader cannot publish');
select throws_ok($$ select public.trash_work('00000000-0000-0000-0000-00000000f073') $$,
  '42501', null, 'a reader cannot move a work to Trash');
select throws_ok($$ select public.purge_work('00000000-0000-0000-0000-00000000f073', 'placeholder-m4-translation') $$,
  '42501', null, 'a reader cannot delete a work permanently');
select throws_ok($$ select public.create_section('00000000-0000-0000-0000-00000000f072', 'x', 'x') $$,
  '42501', null, 'a reader cannot add a chapter');
select throws_ok($$ select public.add_collection_item('00000000-0000-0000-0000-00000000d071', '00000000-0000-0000-0000-00000000f073') $$,
  '42501', null, 'a reader cannot change a collection');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'aal1');
select throws_ok($$ select public.publish_work('00000000-0000-0000-0000-00000000f071', 1) $$,
  '42501', null, 'ST-04: an aal1 admin cannot publish');
select throws_ok($$ select public.trash_work('00000000-0000-0000-0000-00000000f073') $$,
  '42501', null, 'ST-04: an aal1 admin cannot move a work to Trash');
select throws_ok($$ select public.move_section(gen_random_uuid(), 1) $$,
  '42501', null, 'ST-04: an aal1 admin cannot reorder chapters');

-- ── Creating a work: both rows or neither ───────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'aal2');
select lives_ok($$ select public.create_work('poem', 'ne', 'placeholder-m4-new', 'नमुना नयाँ (placeholder)') $$,
  'create_work creates a work');
select results_eq(
  $$ select w.kind::text, w.status::text, d.title, d.version from public.works w
     join public.work_drafts d on d.work_id = w.id where w.slug = 'placeholder-m4-new' $$,
  $$ values ('poem'::text, 'draft'::text, 'नमुना नयाँ (placeholder)'::text, 1) $$,
  'the work and its draft are created together');
select throws_ok($$ select public.create_work('poem', 'ne', 'placeholder-m4-new', 'Placeholder') $$,
  '23505', null, 'a web address already in use is refused');
select throws_ok($$ select public.create_work('poem', 'en', 'placeholder-m4-bad', '') $$,
  '23514', null, 'an invalid title is refused');
select is_empty($$ select id from public.works where slug = 'placeholder-m4-bad' $$,
  'a refused draft leaves no work behind (atomic)');

-- ── Publishing exactly the previewed version ────────────────────────────────────────────
select results_eq(
  $$ select outcome, new_version from public.save_work_draft('00000000-0000-0000-0000-00000000f071', 1,
       'नमुना कविता (placeholder)', (select doc from verse_doc), 'manual') $$,
  $$ values ('saved'::text, 2) $$, 'the poem draft is saved as version 2');
select throws_ok($$ select public.publish_work('00000000-0000-0000-0000-00000000f071', 1) $$,
  'PT409', null, 'publishing an older version than the draft is refused');
select results_eq(
  $$ select status::text, published_doc from public.works where id = '00000000-0000-0000-0000-00000000f071' $$,
  $$ values ('draft'::text, null::jsonb) $$, 'a refused publication changes nothing');
select is_empty(
  $$ select id from public.work_revisions where work_id = '00000000-0000-0000-0000-00000000f071' and reason = 'publish' $$,
  'a refused publication records no revision');
select results_eq(
  $$ select status::text, published_version from public.publish_work('00000000-0000-0000-0000-00000000f071', 2) $$,
  $$ values ('published'::text, 2) $$, 'publishing the previewed version succeeds');
select is(
  (select published_doc from public.works where id = '00000000-0000-0000-0000-00000000f071'),
  (select doc from verse_doc),
  'the published verse is byte-identical: indentation, tab, blank line, trailing spaces, danda');

-- The published version is independent of later draft edits.
select results_eq(
  $$ select outcome from public.save_work_draft('00000000-0000-0000-0000-00000000f071', 2,
       'नमुना कविता, परिमार्जित (placeholder)', tests.doc('Placeholder later edit.'), 'autosave') $$,
  $$ values ('saved'::text) $$, 'the author keeps editing after publication');
select tests.as_anon();
select results_eq(
  $$ select title, published_doc from public.works where id = '00000000-0000-0000-0000-00000000f071' $$,
  $$ select 'नमुना कविता (placeholder)'::text, doc from verse_doc $$,
  'readers still see the published version, not the newer draft');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'aal2');

select throws_ok(
  $$ select public.publish_work((select id from public.works where slug = 'placeholder-m4-new'), 1) $$,
  '22023', null, 'a work with no text cannot be published');

-- ── Chapters ────────────────────────────────────────────────────────────────────────────
select throws_ok($$ select public.create_section('00000000-0000-0000-0000-00000000f071', 'x', 'x') $$,
  '22023', null, 'poems have no chapters');
select lives_ok($$ select public.create_section('00000000-0000-0000-0000-00000000f072', 'नमुना अध्याय १ (placeholder)', 'one') $$,
  'the admin adds chapter one');
select lives_ok($$ select public.create_section('00000000-0000-0000-0000-00000000f072', 'Placeholder chapter 2', 'two') $$,
  'chapter two');
select lives_ok($$ select public.create_section('00000000-0000-0000-0000-00000000f072', 'Placeholder chapter 3', 'three') $$,
  'chapter three');
select results_eq(
  $$ select slug from public.work_sections where work_id = '00000000-0000-0000-0000-00000000f072' order by position $$,
  array['one', 'two', 'three'], 'new chapters go to the end, in order');
select throws_ok($$ select public.create_section('00000000-0000-0000-0000-00000000f072', 'Placeholder', 'one') $$,
  '23505', null, 'chapter web addresses are unique within a work');

select results_eq(
  $$ select outcome, new_version from public.save_section_draft(
       (select id from public.work_sections where slug = 'one' and work_id = '00000000-0000-0000-0000-00000000f072'),
       1, 'नमुना अध्याय १ (placeholder)', (select doc from verse_doc), 'autosave') $$,
  $$ values ('saved'::text, 2) $$, 'a chapter draft saves with the version check');
select results_eq(
  $$ select outcome, new_version from public.save_section_draft(
       (select id from public.work_sections where slug = 'one' and work_id = '00000000-0000-0000-0000-00000000f072'),
       1, 'Stale placeholder', tests.doc('Stale placeholder.'), 'autosave') $$,
  $$ values ('conflict'::text, 2) $$, 'a stale chapter save is a conflict');
select is(
  (select d.doc from public.work_section_drafts d join public.work_sections s on s.id = d.section_id
   where s.slug = 'one' and s.work_id = '00000000-0000-0000-0000-00000000f072'),
  (select doc from verse_doc), 'the chapter draft keeps the verse exactly');

select throws_ok(
  $$ select public.publish_section((select id from public.work_sections where slug = 'one'
       and work_id = '00000000-0000-0000-0000-00000000f072'), 1) $$,
  'PT409', null, 'publishing an older chapter version is refused');
select results_eq(
  $$ select status::text from public.publish_section((select id from public.work_sections where slug = 'one'
       and work_id = '00000000-0000-0000-0000-00000000f072'), 2) $$,
  array['published'], 'the previewed chapter version is published');
select throws_ok(
  $$ select public.publish_section((select id from public.work_sections where slug = 'two'
       and work_id = '00000000-0000-0000-0000-00000000f072'), 1) $$,
  '22023', null, 'an empty chapter cannot be published');

-- A published chapter of an unpublished work stays hidden, and so does the work.
select tests.as_anon();
select is_empty($$ select id from public.works where id = '00000000-0000-0000-0000-00000000f072' $$,
  'the unpublished story is invisible');
select is_empty($$ select id from public.work_sections where work_id = '00000000-0000-0000-0000-00000000f072' $$,
  'a published chapter does not expose its unpublished work');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'aal2');
select results_eq(
  $$ select status::text from public.publish_work('00000000-0000-0000-0000-00000000f072', 1) $$,
  array['published'], 'a story with chapters publishes with an empty introduction');
select tests.as_anon();
select results_eq(
  $$ select slug from public.work_sections where work_id = '00000000-0000-0000-0000-00000000f072' $$,
  array['one'], 'readers see the published chapter only, never the draft chapters');
select is(
  (select published_doc from public.work_sections where slug = 'one'
   and work_id = '00000000-0000-0000-0000-00000000f072'),
  (select doc from verse_doc), 'the published chapter keeps the verse exactly');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'aal2');
select lives_ok($$ select public.unpublish_section((select id from public.work_sections where slug = 'one'
  and work_id = '00000000-0000-0000-0000-00000000f072')) $$, 'a chapter is unpublished');
select tests.as_anon();
select is_empty($$ select id from public.work_sections where work_id = '00000000-0000-0000-0000-00000000f072' $$,
  'an unpublished chapter disappears');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'aal2');
select lives_ok($$ select public.publish_section((select id from public.work_sections where slug = 'one'
  and work_id = '00000000-0000-0000-0000-00000000f072'), 2) $$, 'and republished');
select lives_ok($$ select public.unpublish_work('00000000-0000-0000-0000-00000000f072') $$,
  'the story is unpublished');
select tests.as_anon();
select is_empty($$ select id from public.work_sections where work_id = '00000000-0000-0000-0000-00000000f072' $$,
  'unpublishing a work hides all its chapters');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'aal2');
select lives_ok($$ select public.publish_work('00000000-0000-0000-0000-00000000f072', 1) $$,
  'the story is published again');

-- A chapter in Trash is hidden even if its status says published.
select tests.as_owner();
update public.work_sections set deleted_at = now()
where slug = 'one' and work_id = '00000000-0000-0000-0000-00000000f072';
select tests.as_anon();
select is_empty($$ select id from public.work_sections where work_id = '00000000-0000-0000-0000-00000000f072' $$,
  'a chapter in Trash is never public');
select tests.as_owner();
update public.work_sections set deleted_at = null
where slug = 'one' and work_id = '00000000-0000-0000-0000-00000000f072';

-- ── Reordering chapters ─────────────────────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'aal2');
select is(public.move_section((select id from public.work_sections where slug = 'three'
  and work_id = '00000000-0000-0000-0000-00000000f072'), -1), true, 'a chapter moves up');
select results_eq(
  $$ select slug from public.work_sections where work_id = '00000000-0000-0000-0000-00000000f072' order by position $$,
  array['one', 'three', 'two'], 'the two chapters swapped places');
select is(public.move_section((select id from public.work_sections where slug = 'one'
  and work_id = '00000000-0000-0000-0000-00000000f072'), -1), false, 'the first chapter cannot move up');
select is(public.move_section((select id from public.work_sections where slug = 'two'
  and work_id = '00000000-0000-0000-0000-00000000f072'), 1), false, 'the last chapter cannot move down');
select throws_ok($$ select public.move_section((select id from public.work_sections where slug = 'two'
  and work_id = '00000000-0000-0000-0000-00000000f072'), 2) $$, '22023', null, 'only one step at a time');

select lives_ok($$ select public.trash_section((select id from public.work_sections where slug = 'three'
  and work_id = '00000000-0000-0000-0000-00000000f072')) $$, 'a chapter goes to Trash');
select is(public.move_section((select id from public.work_sections where slug = 'two'
  and work_id = '00000000-0000-0000-0000-00000000f072'), -1), true, 'moving skips chapters in Trash');
select results_eq(
  $$ select slug from public.work_sections where work_id = '00000000-0000-0000-0000-00000000f072'
       and deleted_at is null order by position $$,
  array['two', 'one'], 'the chapters around the trashed one swapped');
select throws_ok($$ select public.move_section((select id from public.work_sections where slug = 'three'
  and work_id = '00000000-0000-0000-0000-00000000f072'), -1) $$, 'P0002', null,
  'a chapter in Trash cannot be moved');
select is_empty(
  $$ delete from public.work_sections where slug = 'one' and work_id = '00000000-0000-0000-0000-00000000f072'
     returning id $$, 'a chapter outside Trash cannot be deleted directly');

select lives_ok($$ select public.restore_section((select id from public.work_sections where slug = 'three'
  and work_id = '00000000-0000-0000-0000-00000000f072')) $$, 'a chapter is restored');
select results_eq(
  $$ select slug from public.work_sections where work_id = '00000000-0000-0000-0000-00000000f072' order by position $$,
  array['two', 'one', 'three'], 'a restored chapter returns at the end');
select throws_ok($$ select public.purge_section((select id from public.work_sections where slug = 'three'
  and work_id = '00000000-0000-0000-0000-00000000f072'), 'three') $$, 'P0002', null,
  'a chapter outside Trash cannot be deleted permanently');
select lives_ok($$ select public.trash_section((select id from public.work_sections where slug = 'three'
  and work_id = '00000000-0000-0000-0000-00000000f072')) $$, 'back to Trash');
select throws_ok($$ select public.purge_section((select id from public.work_sections where slug = 'three'
  and work_id = '00000000-0000-0000-0000-00000000f072'), 'two') $$, 'P0002', null,
  'permanent deletion needs the chapter''s own web address');
select lives_ok($$ select public.purge_section((select id from public.work_sections where slug = 'three'
  and work_id = '00000000-0000-0000-0000-00000000f072'), 'three') $$, 'the chapter is deleted permanently');
select results_eq(
  $$ select slug from public.work_sections where work_id = '00000000-0000-0000-0000-00000000f072' order by position $$,
  array['two', 'one'], 'only that chapter was deleted');

-- Restoring a chapter revision keeps the current text first.
select results_eq(
  $$ select outcome, new_version from public.restore_section_revision(
       (select id from public.work_sections where slug = 'one' and work_id = '00000000-0000-0000-0000-00000000f072'),
       (select r.id from public.work_revisions r join public.work_sections s on s.id = r.section_id
        where s.slug = 'one' and s.work_id = '00000000-0000-0000-0000-00000000f072' and r.reason = 'publish'
        order by r.created_at limit 1), 2) $$,
  $$ values ('restored'::text, 3) $$, 'a chapter revision is restored');
select ok(exists(
  select 1 from public.work_revisions r join public.work_sections s on s.id = r.section_id
  where s.slug = 'one' and s.work_id = '00000000-0000-0000-0000-00000000f072' and r.reason = 'before_restore'),
  'the chapter text before the restore is kept');

-- ── Collections ─────────────────────────────────────────────────────────────────────────
select is(public.add_collection_item('00000000-0000-0000-0000-00000000d071', '00000000-0000-0000-0000-00000000f071'),
  1, 'a work is added to a series');
select is(public.add_collection_item('00000000-0000-0000-0000-00000000d071', '00000000-0000-0000-0000-00000000f073'),
  2, 'entries go to the end');
select is(public.add_collection_item('00000000-0000-0000-0000-00000000d071', '00000000-0000-0000-0000-00000000f072'),
  3, 'a third entry');
select throws_ok($$ select public.add_collection_item('00000000-0000-0000-0000-00000000d071', '00000000-0000-0000-0000-00000000f071') $$,
  '23505', null, 'a work appears once per collection');
select lives_ok($$ select public.add_collection_item('00000000-0000-0000-0000-00000000d072', '00000000-0000-0000-0000-00000000f071') $$,
  'the same work in a second collection');

select tests.as_anon();
select results_eq(
  $$ select work_id from public.collection_items where collection_id = '00000000-0000-0000-0000-00000000d071' order by position $$,
  array['00000000-0000-0000-0000-00000000f071'::uuid, '00000000-0000-0000-0000-00000000f073'::uuid,
        '00000000-0000-0000-0000-00000000f072'::uuid],
  'readers see the published series in order');
select is_empty($$ select 1 from public.collection_items where collection_id = '00000000-0000-0000-0000-00000000d072' $$,
  'readers see nothing of an unpublished collection');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'aal2');
select results_eq(
  $$ select public.add_collection_item('00000000-0000-0000-0000-00000000d073', w)
     from unnest(array['00000000-0000-0000-0000-00000000f073', '00000000-0000-0000-0000-00000000f071',
                       '00000000-0000-0000-0000-00000000f072']::uuid[]) with ordinality as t(w, n) order by n $$,
  array[1, 2, 3], 'three entries for the ordering tests');
select is(public.move_collection_item('00000000-0000-0000-0000-00000000d073', '00000000-0000-0000-0000-00000000f072', -1),
  true, 'an entry moves up');
select is(public.move_collection_item('00000000-0000-0000-0000-00000000d073', '00000000-0000-0000-0000-00000000f073', -1),
  false, 'the first entry cannot move up');
select throws_ok($$ select public.move_collection_item('00000000-0000-0000-0000-00000000d073', '00000000-0000-0000-0000-00000000f073', 0) $$,
  '22023', null, 'a move needs a direction');
select lives_ok($$ select public.remove_collection_item('00000000-0000-0000-0000-00000000d073', '00000000-0000-0000-0000-00000000f072') $$,
  'an entry is removed');
select results_eq(
  $$ select work_id::text || '@' || position from public.collection_items
     where collection_id = '00000000-0000-0000-0000-00000000d073' order by position $$,
  array['00000000-0000-0000-0000-00000000f073@1', '00000000-0000-0000-0000-00000000f071@2'],
  'removing renumbers the rest without gaps, and removes only the entry');
select ok(exists(select 1 from public.works where id = '00000000-0000-0000-0000-00000000f072'),
  'removing an entry never deletes the work');

select results_eq(
  $$ select status::text from public.unpublish_collection('00000000-0000-0000-0000-00000000d071') $$,
  array['draft'], 'a series is unpublished');
select tests.as_anon();
select is_empty($$ select 1 from public.collections where id = '00000000-0000-0000-0000-00000000d071' $$,
  'an unpublished series disappears');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'aal2');
select results_eq(
  $$ select status::text from public.publish_collection('00000000-0000-0000-0000-00000000d071') $$,
  array['published'], 'and published again');

-- ── Trash and permanent deletion of a work ──────────────────────────────────────────────
select results_eq(
  $$ select status::text, deleted_at is not null from public.trash_work('00000000-0000-0000-0000-00000000f071') $$,
  $$ values ('draft'::text, true) $$, 'moving a published work to Trash also unpublishes it');
select tests.as_anon();
select is_empty($$ select id from public.works where id = '00000000-0000-0000-0000-00000000f071' $$,
  'a work in Trash is invisible');
select results_eq(
  $$ select work_id from public.collection_items where collection_id = '00000000-0000-0000-0000-00000000d071' order by position $$,
  array['00000000-0000-0000-0000-00000000f073'::uuid, '00000000-0000-0000-0000-00000000f072'::uuid],
  'a work in Trash disappears from its series');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'aal2');
select throws_ok($$ select public.trash_work('00000000-0000-0000-0000-00000000f071') $$,
  'P0002', null, 'a work already in Trash cannot be trashed again');
select throws_ok($$ select public.publish_work('00000000-0000-0000-0000-00000000f071', 3) $$,
  'P0002', null, 'a work in Trash cannot be published');
select throws_ok($$ select public.add_collection_item('00000000-0000-0000-0000-00000000d073', '00000000-0000-0000-0000-00000000f071') $$,
  'P0002', null, 'a work in Trash cannot be added to a collection');
select is_empty(
  $$ delete from public.works where id = '00000000-0000-0000-0000-00000000f073' returning id $$,
  'a work outside Trash cannot be deleted directly, even by the admin');
select throws_ok($$ select public.purge_work('00000000-0000-0000-0000-00000000f073', 'placeholder-m4-translation') $$,
  'P0002', null, 'a work outside Trash cannot be deleted permanently');

select results_eq(
  $$ select status::text, deleted_at is null from public.restore_work('00000000-0000-0000-0000-00000000f071') $$,
  $$ values ('draft'::text, true) $$, 'restoring returns the work as a draft');
select tests.as_anon();
select is_empty($$ select id from public.works where id = '00000000-0000-0000-0000-00000000f071' $$,
  'a restored work is not republished by surprise');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070', 'aal2');
select throws_ok($$ select public.restore_work('00000000-0000-0000-0000-00000000f071') $$,
  'P0002', null, 'only a work in Trash can be restored');

select lives_ok($$ select public.trash_work('00000000-0000-0000-0000-00000000f071') $$, 'back to Trash');
select throws_ok($$ select public.purge_work('00000000-0000-0000-0000-00000000f071', 'placeholder-m4-translation') $$,
  'P0002', null, 'permanent deletion needs the work''s own web address');
select ok(exists(select 1 from public.works where id = '00000000-0000-0000-0000-00000000f071'),
  'a refused deletion deletes nothing');
select is(public.purge_work('00000000-0000-0000-0000-00000000f071', 'placeholder-m4-poem'),
  '00000000-0000-0000-0000-00000000f071'::uuid, 'the work is deleted permanently');

select is_empty($$ select 1 from public.works where id = '00000000-0000-0000-0000-00000000f071' $$,
  'the work is gone');
select is_empty($$ select 1 from public.work_drafts where work_id = '00000000-0000-0000-0000-00000000f071' $$,
  'its draft is gone');
select is_empty($$ select 1 from public.work_revisions where work_id = '00000000-0000-0000-0000-00000000f071' $$,
  'its history is gone');
select is_empty($$ select 1 from public.collection_items where work_id = '00000000-0000-0000-0000-00000000f071' $$,
  'its collection entries are gone');
select results_eq(
  $$ select count(*)::int from public.collections where id in ('00000000-0000-0000-0000-00000000d071',
       '00000000-0000-0000-0000-00000000d072', '00000000-0000-0000-0000-00000000d073') $$,
  array[3], 'the collections themselves remain');
select results_eq(
  $$ select work_id from public.collection_items where collection_id = '00000000-0000-0000-0000-00000000d071' order by position $$,
  array['00000000-0000-0000-0000-00000000f073'::uuid, '00000000-0000-0000-0000-00000000f072'::uuid],
  'the other works stay in the series, in order');
select ok(exists(select 1 from public.media where id = '00000000-0000-0000-0000-00000000c071'),
  'shared media is never deleted');
select results_eq(
  $$ select id, cover_media_id, translation_group from public.works
     where id in ('00000000-0000-0000-0000-00000000f072', '00000000-0000-0000-0000-00000000f073') order by id $$,
  $$ values ('00000000-0000-0000-0000-00000000f072'::uuid, '00000000-0000-0000-0000-00000000c071'::uuid, null::uuid),
            ('00000000-0000-0000-0000-00000000f073'::uuid, '00000000-0000-0000-0000-00000000c071'::uuid,
             '00000000-0000-0000-0000-00000000e071'::uuid) $$,
  'other works keep their media and their translation link');
select is(public.move_collection_item('00000000-0000-0000-0000-00000000d071', '00000000-0000-0000-0000-00000000f072', -1),
  true, 'moving still works across the gap the deleted work left');
select results_eq(
  $$ select work_id from public.collection_items where collection_id = '00000000-0000-0000-0000-00000000d071' order by position $$,
  array['00000000-0000-0000-0000-00000000f072'::uuid, '00000000-0000-0000-0000-00000000f073'::uuid],
  'the series order is updated');

-- Collections: only unpublished ones can be deleted, and never their works.
select is_empty(
  $$ delete from public.collections where id = '00000000-0000-0000-0000-00000000d071' returning id $$,
  'a published collection cannot be deleted');
select lives_ok($$ select public.unpublish_collection('00000000-0000-0000-0000-00000000d071') $$,
  'unpublish first');
select results_eq(
  $$ delete from public.collections where id = '00000000-0000-0000-0000-00000000d071' returning id $$,
  $$ values ('00000000-0000-0000-0000-00000000d071'::uuid) $$, 'then it can be deleted');
select results_eq(
  $$ select count(*)::int from public.works where id in ('00000000-0000-0000-0000-00000000f072', '00000000-0000-0000-0000-00000000f073') $$,
  array[2], 'deleting a collection keeps its works');

-- ── Audit ───────────────────────────────────────────────────────────────────────────────
select ok(
  (select array_agg(distinct action) from public.audit_log where actor_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa070')
  @> array['work.created', 'work.status', 'work.deleted', 'work.restored', 'work.purged',
           'section.created', 'section.status', 'section.deleted', 'section.restored', 'section.purged',
           'collection.status', 'collection.item_added', 'collection.item_removed', 'collection.deleted'],
  'publishing, Trash, deletion, chapters and collection changes are audited with the acting admin');

select * from finish();
rollback;
