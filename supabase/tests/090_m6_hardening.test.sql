-- Phase 3 M6 · migration 11: Tier 2 permissions (OI-33), move_part (OI-36), settings and
-- structure audit, per-work reading direction, media-public private (OI-34 N4).
-- Positive and negative cases for every rule. Fabricated placeholder data only.
begin;
select no_plan();

-- ── Fixtures (as the owner) ─────────────────────────────────────────────────────────────
select tests.create_user('11111111-1111-1111-1111-111111111090', 'reader090@example.test');
select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa090', 'admin090@example.test');
select tests.make_admin('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa090');

insert into public.works (id, kind, status, slug, lang, title, published_doc, published_version, published_at)
values ('00000000-0000-0000-0000-00000000e091', 'manga', 'published', 'placeholder-m6-manga', 'en',
        'Placeholder manga', tests.doc(), 1, now());
insert into public.work_drafts (work_id, title) values ('00000000-0000-0000-0000-00000000e091', 'Placeholder manga');
select tests.create_work('00000000-0000-0000-0000-00000000e092', 'placeholder-m6-poem');

insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
values
  ('00000000-0000-0000-0000-00000000f091', 'image', 'original', '00000000-0000-0000-0000-00000000e091', null,
   'originals/00000000-0000-0000-0000-00000000f091.png', 'image/png', 10, repeat('1', 64)),
  ('00000000-0000-0000-0000-00000000f092', 'image', 'original', '00000000-0000-0000-0000-00000000e092', null,
   'originals/00000000-0000-0000-0000-00000000f092.png', 'image/png', 10, repeat('2', 64));

insert into public.work_parts (id, work_id, position, slug, title)
values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000e091', 1, 'part-one', 'Placeholder part one'),
       ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000e091', 2, 'part-two', 'Placeholder part two'),
       ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-00000000e091', 3, 'part-three', 'Placeholder part three');
insert into public.work_sections (id, work_id, position, slug, status)
values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000e091', 1, 'm6-one', 'draft'),
       ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000e092', 1, 'm6-poem-one', 'draft');
insert into public.collections (id, slug, lang, title)
values ('00000000-0000-0000-0000-0000000000d1', 'placeholder-m6-collection', 'en', 'Placeholder collection');
insert into public.collection_items (collection_id, work_id, position)
values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000e091', 1);

create function tests.m6_audits(p_action text) returns bigint language sql as
$$ select count(*) from public.audit_log where action = p_action $$;
create function tests.m6_parts() returns text language sql as
$$ select string_agg(slug, ',' order by position) from public.work_parts
   where work_id = '00000000-0000-0000-0000-00000000e091' $$;
grant execute on function tests.m6_audits(text), tests.m6_parts() to anon, authenticated;

-- ── 1. A: column privileges (OI-33) ─────────────────────────────────────────────────────
select ok(
  not has_table_privilege('authenticated', 'public.works', 'insert')
  and not has_table_privilege('authenticated', 'public.works', 'update')
  and not has_any_column_privilege('authenticated', 'public.works', 'insert')
  and not has_any_column_privilege('authenticated', 'public.works', 'update'),
  'no column of works can be inserted or updated through the Data API');
select ok(
  not has_any_column_privilege('authenticated', 'public.work_sections', 'insert')
  and not has_any_column_privilege('authenticated', 'public.work_sections', 'update'),
  'no column of work_sections (position, status, snapshot, trash, part, cover) is directly writable');
select ok(
  not has_any_column_privilege('authenticated', 'public.collection_items', 'insert')
  and not has_any_column_privilege('authenticated', 'public.collection_items', 'update'),
  'collection entries and their positions change only through functions');
select ok(
  not has_any_column_privilege('authenticated', 'public.work_revisions', 'insert')
  and not has_any_column_privilege('authenticated', 'public.work_revisions', 'update'),
  'revisions are written only by functions and are immutable');
select ok(
  not has_column_privilege('authenticated', 'public.collections', 'status', 'update')
  and not has_column_privilege('authenticated', 'public.collections', 'status', 'insert')
  and not has_column_privilege('authenticated', 'public.collections', 'published_at', 'update')
  and not has_column_privilege('authenticated', 'public.collections', 'published_at', 'insert'),
  'M6-3: collection status and publication date are locked');
select ok(
  has_column_privilege('authenticated', 'public.collections', 'title', 'update')
  and has_column_privilege('authenticated', 'public.collections', 'description', 'update')
  and has_column_privilege('authenticated', 'public.collections', 'slug', 'update')
  and has_column_privilege('authenticated', 'public.collections', 'cover_media_id', 'update')
  and has_column_privilege('authenticated', 'public.collections', 'title', 'insert'),
  'M6-3: collection title, description, web address and cover stay editable');
select ok(
  not has_any_column_privilege('authenticated', 'public.work_parts', 'insert')
  and not has_column_privilege('authenticated', 'public.work_parts', 'position', 'update')
  and has_column_privilege('authenticated', 'public.work_parts', 'title', 'update')
  and has_column_privilege('authenticated', 'public.work_parts', 'slug', 'update')
  and has_column_privilege('authenticated', 'public.work_parts', 'cover_media_id', 'update'),
  'parts: created and moved only by functions; title, web address and cover editable');
select ok(
  has_table_privilege('authenticated', 'public.works', 'delete')
  and has_table_privilege('authenticated', 'public.work_parts', 'delete')
  and has_table_privilege('authenticated', 'public.collection_items', 'delete'),
  'delete rights are unchanged (RLS still limits them to the aal2 admin)');

-- The aal2 administrator's own direct writes are refused …
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa090', 'aal2');
select throws_ok($$ update public.works set status = 'draft' where id = '00000000-0000-0000-0000-00000000e091' $$,
  '42501', null, 'the aal2 admin cannot change a work''s status directly');
select throws_ok($$ update public.works set published_doc = tests.doc('Placeholder forged.')
                    where id = '00000000-0000-0000-0000-00000000e091' $$,
  '42501', null, 'nor its published snapshot');
select throws_ok($$ update public.works set deleted_at = now() where id = '00000000-0000-0000-0000-00000000e091' $$,
  '42501', null, 'nor move it to Trash');
select throws_ok($$ update public.works set featured_rank = 1, comments_enabled = false
                    where id = '00000000-0000-0000-0000-00000000e091' $$,
  '42501', null, 'M6-4: settings without an interface are locked');
select throws_ok($$ update public.work_sections set position = 9 where id = '00000000-0000-0000-0000-0000000000c1' $$,
  '42501', null, 'nor move a chapter directly');
select throws_ok($$ update public.work_sections set status = 'published' where id = '00000000-0000-0000-0000-0000000000c1' $$,
  '42501', null, 'nor publish a chapter directly');
select throws_ok($$ update public.collection_items set position = 5
                    where collection_id = '00000000-0000-0000-0000-0000000000d1' $$,
  '42501', null, 'nor move a collection entry directly');
select throws_ok($$ update public.collections set status = 'published' where id = '00000000-0000-0000-0000-0000000000d1' $$,
  '42501', null, 'nor publish a collection directly');
select throws_ok($$ insert into public.work_revisions (work_id, title, doc, reason)
                    values ('00000000-0000-0000-0000-00000000e091', 'Placeholder', tests.doc(), 'publish') $$,
  '42501', null, 'nor forge a revision');
select throws_ok($$ update public.work_parts set position = 9 where id = '00000000-0000-0000-0000-0000000000b1' $$,
  '42501', null, 'nor move a part directly');
select throws_ok($$ insert into public.work_parts (work_id, position, slug, title)
                    values ('00000000-0000-0000-0000-00000000e091', 9, 'part-x', 'Placeholder') $$,
  '42501', null, 'nor insert a part with a chosen position');
-- … while the permitted edits still work.
select results_eq($$ update public.collections set title = 'Placeholder collection renamed'
                     where id = '00000000-0000-0000-0000-0000000000d1' returning id $$,
  array['00000000-0000-0000-0000-0000000000d1'::uuid], 'collection titles stay editable');
select results_eq($$ update public.work_parts set title = 'Placeholder part one renamed'
                     where id = '00000000-0000-0000-0000-0000000000b1' returning id $$,
  array['00000000-0000-0000-0000-0000000000b1'::uuid], 'part titles stay editable');

-- ── 2. The controlled functions: invoker wrappers over private definer helpers ──────────
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef and p.proname in (
       'create_work', 'publish_work', 'unpublish_work', 'trash_work', 'restore_work',
       'create_section', 'publish_section', 'unpublish_section', 'trash_section', 'restore_section',
       'restore_section_revision', 'restore_work_revision', 'save_manga_draft', 'save_section_draft',
       'save_work_draft', 'publish_collection', 'unpublish_collection', 'add_collection_item',
       'remove_collection_item', 'set_work_media', 'set_work_reading_direction',
       'set_chapter_details', 'keep_unsaved_copy', 'create_part', 'move_part') $$,
  'every public wrapper is SECURITY INVOKER');
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'private' and (p.proname like '%\_apply' or p.proname = 'move_part_audited')
       and not (p.prosecdef and position('private.require_admin_aal2()' in p.prosrc) > 0
                and p.proconfig @> array['search_path=""']) $$,
  'every private helper is SECURITY DEFINER, pins search_path and requires the aal2 admin');
select ok(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private' and (p.proname like '%\_apply' or p.proname = 'move_part_audited')) >= 25,
  'the 19 moved functions and the 6 new helpers exist in private');
select ok(
  not has_function_privilege('anon', 'private.publish_work_apply(uuid, integer)', 'execute')
  and not has_function_privilege('anon', 'private.move_part_audited(uuid, integer)', 'execute')
  and not has_function_privilege('anon', 'public.move_part(uuid, integer)', 'execute')
  and not has_function_privilege('anon', 'public.set_work_media(uuid, text, uuid)', 'execute'),
  'anon can execute neither the wrappers nor the helpers');

-- Version checks are unchanged through the wrappers.
select throws_ok($$ select public.publish_work('00000000-0000-0000-0000-00000000e092', 0) $$,
  'PT409', null, 'publish_work still refuses a version other than the draft''s');
select results_eq($$ select status::text from public.unpublish_work('00000000-0000-0000-0000-00000000e092') $$,
  array['draft'], 'unpublish_work works through its wrapper');
select results_eq($$ select status::text from public.publish_work('00000000-0000-0000-0000-00000000e092', 1) $$,
  array['published'], 'publish_work works through its wrapper');
select is(
  (select actor_id from public.audit_log
   where action = 'work.status' and entity_id = '00000000-0000-0000-0000-00000000e092'
   order by id desc limit 1),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa090'::uuid,
  'the audit still names the acting admin, not the function owner');

-- ── 3. New functions: covers, PDF, reading direction, chapter details, unsaved copies ───
select is(public.set_work_media('00000000-0000-0000-0000-00000000e091', 'cover', '00000000-0000-0000-0000-00000000f091'),
  'placeholder-m6-manga', 'set_work_media sets a cover and returns the web address');
select results_eq(
  $$ select entity, entity_id, meta from public.audit_log where action = 'work.settings_changed' $$,
  $$ values ('works'::text, '00000000-0000-0000-0000-00000000e091'::uuid,
             jsonb_build_object('cover_media_id', jsonb_build_object('from', null,
               'to', '00000000-0000-0000-0000-00000000f091'))) $$,
  'C: the cover change is audited with old and new ids only');
select lives_ok($$ select public.set_work_media('00000000-0000-0000-0000-00000000e091', 'cover', '00000000-0000-0000-0000-00000000f091') $$,
  'setting the same cover again');
select is(tests.m6_audits('work.settings_changed'), 1::bigint, 'C: an unchanged value writes no entry');
select throws_ok($$ select public.set_work_media('00000000-0000-0000-0000-00000000e091', 'cover', '00000000-0000-0000-0000-00000000f092') $$,
  '23514', null, 'another work''s image cannot be the cover');
select throws_ok($$ select public.set_work_media('00000000-0000-0000-0000-00000000e091', 'banner', null) $$,
  '22023', null, 'unknown slots are refused');
select throws_ok($$ select public.set_work_media('00000000-0000-0000-0000-00000000ffff', 'cover', null) $$,
  'P0002', null, 'an unknown work fails cleanly');
select is(public.set_work_media('00000000-0000-0000-0000-00000000e091', 'cover', null),
  'placeholder-m6-manga', 'the cover can be removed');

select is(public.set_work_reading_direction('00000000-0000-0000-0000-00000000e091', 'rtl'),
  'placeholder-m6-manga', 'D: a manga work reads right to left');
select is(
  (select meta from public.audit_log where action = 'work.settings_changed' order by id desc limit 1),
  '{"reading_direction": {"from": "ltr", "to": "rtl"}}'::jsonb, 'C: the direction change is audited');
select throws_ok($$ select public.set_work_reading_direction('00000000-0000-0000-0000-00000000e091', 'up') $$,
  '23514', null, 'D: only ltr and rtl');
select throws_ok($$ select public.set_work_reading_direction('00000000-0000-0000-0000-00000000e092', 'rtl') $$,
  '22023', null, 'D: only manga and illustrated works have a reading direction');
select is((select reading_direction from public.works where id = '00000000-0000-0000-0000-00000000e092'),
  'ltr', 'D: existing works default to left to right');

select lives_ok($$ select public.set_chapter_details('00000000-0000-0000-0000-00000000e091',
                     '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b2',
                     '00000000-0000-0000-0000-00000000f091') $$,
  'set_chapter_details sets a chapter''s part and cover');
select results_eq(
  $$ select meta from public.audit_log where action = 'section.details_changed' $$,
  $$ values (jsonb_build_object(
       'work_id', '00000000-0000-0000-0000-00000000e091',
       'part_id', jsonb_build_object('from', null, 'to', '00000000-0000-0000-0000-0000000000b2'),
       'cover_media_id', jsonb_build_object('from', null, 'to', '00000000-0000-0000-0000-00000000f091'))) $$,
  'C: the chapter change is audited with ids only');
select throws_ok($$ select public.set_chapter_details('00000000-0000-0000-0000-00000000e092',
                      '00000000-0000-0000-0000-0000000000c1', null, null) $$,
  'P0002', null, 'a chapter is changed only within its own work');
select throws_ok($$ select public.set_chapter_details('00000000-0000-0000-0000-00000000e092',
                      '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1', null) $$,
  '23503', null, 'a chapter cannot join a part of another work');
select throws_ok($$ select public.set_chapter_details('00000000-0000-0000-0000-00000000e092',
                      '00000000-0000-0000-0000-0000000000c2', null, '00000000-0000-0000-0000-00000000f091') $$,
  '23514', null, 'a chapter cannot use another work''s image');

select throws_ok($$ select public.keep_unsaved_copy('00000000-0000-0000-0000-00000000e092',
                      '00000000-0000-0000-0000-0000000000c1', 'Placeholder', tests.doc()) $$,
  'P0002', null, 'an unsaved copy cannot be filed under another work''s chapter');
select lives_ok($$ select public.keep_unsaved_copy('00000000-0000-0000-0000-00000000e091',
                     '00000000-0000-0000-0000-0000000000c1', 'Placeholder unsaved', tests.doc('Placeholder unsaved.')) $$,
  'keep_unsaved_copy keeps the text');
select results_eq(
  $$ select reason, created_by from public.work_revisions where title = 'Placeholder unsaved' $$,
  $$ values ('unsaved_copy'::text, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa090'::uuid) $$,
  'with the fixed reason and the acting admin');

update public.collections set cover_media_id = null where id = '00000000-0000-0000-0000-0000000000d1';
select is(tests.m6_audits('collection.settings_changed'), 0::bigint,
  'C: a collection update that leaves the cover unchanged writes no entry');

-- ── 4. B: parts are created last and moved in one audited transaction (OI-36) ───────────
select lives_ok($$ select public.create_part('00000000-0000-0000-0000-00000000e091', 'part-four', 'Placeholder part four', null) $$,
  'create_part adds a part');
select is(tests.m6_parts(), 'part-one,part-two,part-three,part-four', 'a new part is placed last');
select throws_ok($$ select public.create_part('00000000-0000-0000-0000-00000000e091', 'part-four', 'Placeholder', null) $$,
  '23505', null, 'part web addresses stay unique within a work');

select is(public.move_part('00000000-0000-0000-0000-0000000000b3', -1), true, 'part three moves up');
select lives_ok($$ set constraints public.work_parts_position_key immediate $$,
  'positions are unique once the move is complete');
set constraints public.work_parts_position_key deferred;
select is(tests.m6_parts(), 'part-one,part-three,part-two,part-four', 'the two parts swapped places');
select results_eq(
  $$ select entity, entity_id, meta from public.audit_log where action = 'part.moved' $$,
  $$ values ('work_parts'::text, '00000000-0000-0000-0000-0000000000b3'::uuid,
             jsonb_build_object('work_id', '00000000-0000-0000-0000-00000000e091'::uuid, 'from', 3, 'to', 2,
                                'swapped_with', '00000000-0000-0000-0000-0000000000b2'::uuid)) $$,
  'one audit entry for one part move');
select is(public.move_part('00000000-0000-0000-0000-0000000000b1', -1), false, 'the first part cannot move up');
select throws_ok($$ select public.move_part('00000000-0000-0000-0000-0000000000b1', 2) $$,
  '22023', null, 'the direction is -1 or 1');
select throws_ok($$ select public.move_part('00000000-0000-0000-0000-00000000ffff', 1) $$,
  'P0002', null, 'an unknown part fails cleanly');
select throws_ok(
  $$ do $x$ begin
       perform public.move_part('00000000-0000-0000-0000-0000000000b1', 1);
       raise exception 'placeholder forced failure' using errcode = 'P0001';
     end $x$ $$,
  'P0001', null, 'a transaction fails after a part move');
select is(tests.m6_parts(), 'part-one,part-three,part-two,part-four', 'the failed move changed no position');
select is(tests.m6_audits('part.moved'), 1::bigint, 'and left no audit entry');

-- ── 5. Other roles ──────────────────────────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa090', 'aal1');
select throws_ok($$ select public.move_part('00000000-0000-0000-0000-0000000000b1', 1) $$,
  '42501', null, 'ST-04: an aal1 admin cannot move parts');
select throws_ok($$ select public.set_work_reading_direction('00000000-0000-0000-0000-00000000e091', 'ltr') $$,
  '42501', null, 'ST-04: nor change the reading direction');
select tests.authenticate_as('11111111-1111-1111-1111-111111111090', 'aal2');
select throws_ok($$ select public.create_part('00000000-0000-0000-0000-00000000e091', 'part-r', 'Placeholder', null) $$,
  '42501', null, 'a reader cannot create parts');
select throws_ok($$ select public.set_chapter_details('00000000-0000-0000-0000-00000000e091',
                      '00000000-0000-0000-0000-0000000000c1', null, null) $$,
  '42501', null, 'a reader cannot change chapters');
select throws_ok($$ select public.keep_unsaved_copy('00000000-0000-0000-0000-00000000e091', null, 'x', tests.doc()) $$,
  '42501', null, 'a reader cannot write revisions');
select throws_ok($$ select private.publish_work_apply('00000000-0000-0000-0000-00000000e092', 1) $$,
  '42501', null, 'a reader cannot call an internal helper directly');
select throws_ok($$ select private.move_part_audited('00000000-0000-0000-0000-0000000000b1', 1) $$,
  '42501', null, 'nor the internal part move');

-- Readers see the reading direction of published works only.
select tests.as_anon();
select is((select reading_direction from public.works where id = '00000000-0000-0000-0000-00000000e091'),
  'rtl', 'D: visitors read the reading direction of a published work');
select tests.as_owner();
update public.works set status = 'draft' where id = '00000000-0000-0000-0000-00000000e091';
select tests.as_anon();
select is_empty($$ select reading_direction from public.works where id = '00000000-0000-0000-0000-00000000e091' $$,
  'D: and nothing of an unpublished one');

-- ── 6. Audit content and E ──────────────────────────────────────────────────────────────
select tests.as_owner();
select is_empty(
  $$ select id from public.audit_log
     where action in ('work.settings_changed', 'section.details_changed', 'collection.settings_changed', 'part.moved')
       and meta ?| array['title', 'text', 'doc', 'filename', 'slug', 'manga_doc', 'pages', 'private_path'] $$,
  'C: settings, structure and part entries never carry titles, text, file names or paths');
select is((select public from storage.buckets where id = 'media-public'), false,
  'E (OI-34 N4): media-public is not a public bucket');
select is((select public from storage.buckets where id = 'media-private'), false,
  'media-private stays private');

select * from finish();
rollback;
