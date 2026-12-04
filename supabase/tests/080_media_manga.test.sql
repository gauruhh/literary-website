-- Phase 3 M5 · migration 10: media roles, privacy (OI-22), parts, manga chapters, import
-- confirmation, snapshot isolation, reference rules, storage rules and audited moves (OI-30).
-- Positive and negative cases for every new rule. Fabricated placeholder data only.
begin;
select no_plan();

-- ── Fixtures (as the owner) ─────────────────────────────────────────────────────────────
select tests.create_user('11111111-1111-1111-1111-111111111080', 'reader080@example.test');
select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'admin080@example.test');
select tests.make_admin('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080');

insert into public.works (id, kind, status, slug, lang, title, published_doc, published_version, published_at)
values
  ('00000000-0000-0000-0000-00000000e081', 'manga', 'published', 'placeholder-m5-manga', 'en',
   'Placeholder manga', tests.doc(), 1, now()),
  ('00000000-0000-0000-0000-00000000e082', 'manga', 'published', 'placeholder-m5-other', 'en',
   'Placeholder other manga', tests.doc(), 1, now());
insert into public.works (id, kind, slug, lang)
values ('00000000-0000-0000-0000-00000000e084', 'manga', 'placeholder-m5-purge', 'en');
insert into public.work_drafts (work_id, title)
values ('00000000-0000-0000-0000-00000000e081', 'Placeholder manga'),
       ('00000000-0000-0000-0000-00000000e082', 'Placeholder other manga'),
       ('00000000-0000-0000-0000-00000000e084', 'Placeholder purge manga');
select tests.create_work('00000000-0000-0000-0000-00000000e083', 'placeholder-m5-poem');

-- Media of e081: an HTML original and its page tree, an image original and its variant.
insert into public.media (id, kind, role, work_id, original_id, private_path, public_path, mime, bytes, sha256)
values
  ('00000000-0000-0000-0000-00000000f081', 'html', 'original', '00000000-0000-0000-0000-00000000e081', null,
   'originals/00000000-0000-0000-0000-00000000f081.html', null, 'text/html', 10, repeat('1', 64)),
  ('00000000-0000-0000-0000-00000000f083', 'image', 'original', '00000000-0000-0000-0000-00000000e081', null,
   'originals/00000000-0000-0000-0000-00000000f083.png', null, 'image/png', 10, repeat('3', 64)),
  ('00000000-0000-0000-0000-00000000f085', 'image', 'original', '00000000-0000-0000-0000-00000000e082', null,
   'originals/00000000-0000-0000-0000-00000000f085.png', null, 'image/png', 10, repeat('5', 64)),
  ('00000000-0000-0000-0000-00000000f086', 'image', 'original', null, null,
   'originals/00000000-0000-0000-0000-00000000f086.png', null, 'image/png', 10, repeat('6', 64)),
  ('00000000-0000-0000-0000-0000000000a4', 'image', 'original', '00000000-0000-0000-0000-00000000e084', null,
   'originals/00000000-0000-0000-0000-0000000000a4.png', null, 'image/png', 10, repeat('8', 64));
insert into public.media (id, kind, role, work_id, original_id, private_path, public_path, mime, bytes, sha256)
values
  ('00000000-0000-0000-0000-00000000f082', 'page_tree', 'page_tree', '00000000-0000-0000-0000-00000000e081',
   '00000000-0000-0000-0000-00000000f081', 'pages/' || repeat('2', 64) || '.json',
   'pages/' || repeat('2', 64) || '.json', 'application/json', 10, repeat('2', 64)),
  ('00000000-0000-0000-0000-00000000f084', 'image', 'variant', '00000000-0000-0000-0000-00000000e081',
   '00000000-0000-0000-0000-00000000f083', 'variants/00000000-0000-0000-0000-00000000f083/800.webp',
   'images/' || repeat('4', 64) || '.webp', 'image/webp', 10, repeat('4', 64)),
  ('00000000-0000-0000-0000-00000000f087', 'image', 'variant', null,
   '00000000-0000-0000-0000-00000000f086', 'variants/00000000-0000-0000-0000-00000000f086/800.webp',
   'images/' || repeat('7', 64) || '.webp', 'image/webp', 10, repeat('7', 64)),
  ('00000000-0000-0000-0000-0000000000a5', 'image', 'variant', '00000000-0000-0000-0000-00000000e084',
   '00000000-0000-0000-0000-0000000000a4', 'variants/00000000-0000-0000-0000-0000000000a4/800.webp',
   null, 'image/webp', 10, repeat('9', 64));
update public.works set cover_media_id = '00000000-0000-0000-0000-00000000f086'
where id = '00000000-0000-0000-0000-00000000e083';

insert into public.work_parts (id, work_id, position, slug, title)
values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000e081', 1,
        'part-one', 'Placeholder part one');

create function tests.m5_section(p_slug text)
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.work_sections where slug = p_slug
    and work_id in ('00000000-0000-0000-0000-00000000e081', '00000000-0000-0000-0000-00000000e082',
                    '00000000-0000-0000-0000-00000000e084');
$$;
create function tests.m5_version(p_slug text)
returns integer language sql stable security definer set search_path = '' as $$
  select d.version from public.work_section_drafts d where d.section_id = tests.m5_section(p_slug);
$$;
create function tests.m5_pages(p_slug text)
returns text language sql stable security definer set search_path = '' as $$
  select string_agg(pg ->> 'id', ',' order by o) from public.work_section_drafts d,
    jsonb_array_elements(d.manga_doc -> 'pages') with ordinality as e(pg, o)
  where d.section_id = tests.m5_section(p_slug);
$$;
create function tests.m5_audits(p_action text)
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.audit_log where action = p_action;
$$;
grant execute on all functions in schema tests to anon, authenticated;

-- ── 1. Structure ────────────────────────────────────────────────────────────────────────
select hasnt_table('public', 'manga_pages', 'manga_pages is gone (pages live in chapter documents)');
select is_empty($$ select p.proname from pg_proc p where p.prosrc ilike '%manga_pages%' $$,
  'no function refers to manga_pages');
select is_empty($$ select viewname from pg_views where schemaname = 'public' $$,
  'no view in public (none can expose private media columns)');
select has_table('public', 'work_parts', 'work_parts exists');
select ok(enum_range(null::public.media_kind)::text[] @> array['html', 'svg', 'page_tree'],
  'media kinds include html, svg and page_tree');
select has_column('public', 'work_section_drafts', 'manga_doc', 'drafts have a manga document');
select has_column('public', 'work_sections', 'published_manga_doc', 'chapters have a published manga edition');

-- ── 2. Media rules (metadata and paths) ─────────────────────────────────────────────────
select throws_ok($$ insert into public.media (id, kind, role, work_id, private_path, public_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c1', 'html', 'original', '00000000-0000-0000-0000-00000000e081',
          'originals/00000000-0000-0000-0000-0000000000c1.html', 'pages/' || repeat('a', 64) || '.json',
          'text/html', 1, repeat('a', 64)) $$,
  '23514', null, 'an HTML original can never be public');
select throws_ok($$ insert into public.media (id, kind, role, work_id, private_path, public_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c2', 'image', 'original', '00000000-0000-0000-0000-00000000e081',
          'originals/00000000-0000-0000-0000-0000000000c2.png', 'images/' || repeat('a', 64) || '.png',
          'image/png', 1, repeat('a', 64)) $$,
  '23514', null, 'an uploaded image original is never public (only processed copies)');
select throws_ok($$ insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c3', 'html', 'variant', '00000000-0000-0000-0000-00000000e081',
          '00000000-0000-0000-0000-00000000f081',
          'variants/00000000-0000-0000-0000-00000000f081/800.webp', 'text/html', 1, repeat('a', 64)) $$,
  '23514', null, 'HTML cannot be a variant');
select throws_ok($$ insert into public.media (id, kind, role, work_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c4', 'image', 'variant', '00000000-0000-0000-0000-00000000e081',
          'variants/00000000-0000-0000-0000-00000000f083/800.webp', 'image/webp', 1, repeat('a', 64)) $$,
  '23514', null, 'a variant needs its original');
select throws_ok($$ insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c5', 'image', 'original', '00000000-0000-0000-0000-00000000e081',
          '00000000-0000-0000-0000-00000000f083',
          'originals/00000000-0000-0000-0000-0000000000c5.png', 'image/png', 1, repeat('a', 64)) $$,
  '23514', null, 'an original has no original');
select throws_ok($$ insert into public.media (id, kind, role, work_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c6', 'image', 'original', '00000000-0000-0000-0000-00000000e081',
          'originals/placeholder.png', 'image/png', 1, repeat('a', 64)) $$,
  '23514', null, 'an original lives at originals/<its id>.<ext>');
select throws_ok($$ insert into public.media (id, kind, role, work_id, original_id, private_path, public_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c7', 'image', 'variant', '00000000-0000-0000-0000-00000000e081',
          '00000000-0000-0000-0000-00000000f083', 'variants/00000000-0000-0000-0000-00000000f083/400.webp',
          'placeholder.webp', 'image/webp', 1, repeat('a', 64)) $$,
  '23514', null, 'public copies use content-hashed names');
select throws_ok($$ insert into public.media (id, kind, role, work_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c8', 'image', 'original', '00000000-0000-0000-0000-00000000e081',
          'originals/00000000-0000-0000-0000-0000000000c8.png', 'text/html', 1, repeat('a', 64)) $$,
  '23514', null, 'kind and MIME type must agree');
select throws_ok($$ insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c9', 'image', 'variant', '00000000-0000-0000-0000-00000000e082',
          '00000000-0000-0000-0000-00000000f083', 'variants/00000000-0000-0000-0000-00000000f083/400.webp',
          'image/webp', 1, repeat('a', 64)) $$,
  '23514', null, 'a variant belongs to the work of its original');
select throws_ok($$ insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000ca', 'page_tree', 'page_tree', '00000000-0000-0000-0000-00000000e081',
          '00000000-0000-0000-0000-00000000f083', 'pages/' || repeat('b', 64) || '.json',
          'application/json', 1, repeat('b', 64)) $$,
  '23514', null, 'page trees come from HTML originals only');
select throws_ok($$ insert into public.media (id, kind, role, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000cb', 'pdf', 'original',
          'originals/00000000-0000-0000-0000-0000000000cb.pdf', 'application/pdf', 1, repeat('a', 64)) $$,
  '23514', null, 'only images can be shared between works');

-- ── 3. OI-22: private columns are not readable through the Data API ─────────────────────
select ok(
  not has_column_privilege('anon', 'public.media', 'private_path', 'select')
  and not has_column_privilege('anon', 'public.media', 'filename', 'select')
  and not has_column_privilege('anon', 'public.media', 'sha256', 'select')
  and not has_column_privilege('anon', 'public.media', 'original_id', 'select')
  and not has_column_privilege('anon', 'public.media', 'work_id', 'select')
  and not has_column_privilege('authenticated', 'public.media', 'private_path', 'select')
  and not has_column_privilege('authenticated', 'public.media', 'filename', 'select')
  and not has_column_privilege('authenticated', 'public.media', 'sha256', 'select')
  and not has_column_privilege('authenticated', 'public.media', 'original_id', 'select')
  and not has_column_privilege('authenticated', 'public.media', 'work_id', 'select'),
  'OI-22: no API role can select private media columns');
select ok(
  has_column_privilege('anon', 'public.media', 'public_path', 'select')
  and has_column_privilege('anon', 'public.media', 'alt_text_ne', 'select')
  and has_column_privilege('anon', 'public.media', 'width', 'select')
  and has_column_privilege('authenticated', 'public.media', 'public_path', 'select'),
  'the public metadata stays readable');
select is_empty(
  $$ select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
       and p.prosrc ilike '%private_path%' and p.proname <> 'admin_media_details' $$,
  'no other public function returns private media paths');

select tests.as_anon();
select throws_ok($$ select private_path from public.media $$, '42501', null,
  'OI-22: anon cannot read media paths');
select throws_ok($$ select * from public.media $$, '42501', null,
  'OI-22: anon cannot select every column');
select lives_ok($$ select id, kind, role, public_path, mime, bytes, width, height, alt_text_en from public.media $$,
  'anon reads the public media columns');
select throws_ok($$ select * from public.admin_media_details(array['00000000-0000-0000-0000-00000000f081'::uuid]) $$,
  '42501', null, 'anon cannot call admin_media_details');

select tests.authenticate_as('11111111-1111-1111-1111-111111111080', 'aal2');
select throws_ok($$ select sha256, filename from public.media $$, '42501', null,
  'OI-22: a reader cannot read private media columns');
select throws_ok($$ select * from public.admin_media_details(array['00000000-0000-0000-0000-00000000f081'::uuid]) $$,
  '42501', null, 'a reader cannot call admin_media_details');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal1');
select throws_ok($$ select * from public.admin_media_details(array['00000000-0000-0000-0000-00000000f081'::uuid]) $$,
  '42501', null, 'an aal1 admin cannot read private media details');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select results_eq(
  $$ select private_path from public.admin_media_details(array['00000000-0000-0000-0000-00000000f081'::uuid]) $$,
  array['originals/00000000-0000-0000-0000-00000000f081.html'],
  'the aal2 admin reads private details through admin_media_details');

-- ── 4. Chapters and parts ───────────────────────────────────────────────────────────────
select lives_ok($$ select public.create_section('00000000-0000-0000-0000-00000000e081', 'Placeholder chapter one', 'm5-one') $$,
  'manga works have chapters');
select lives_ok($$ select public.create_section('00000000-0000-0000-0000-00000000e081', 'Placeholder chapter two', 'm5-two') $$,
  'a second chapter');
select lives_ok($$ select public.create_section('00000000-0000-0000-0000-00000000e082', 'Placeholder other chapter', 'm5-other-one') $$,
  'a chapter of the other manga');
select lives_ok($$ select public.create_section('00000000-0000-0000-0000-00000000e084', 'Placeholder purge chapter', 'm5-purge-one') $$,
  'a chapter of the manga to be deleted');
select throws_ok($$ select public.create_section('00000000-0000-0000-0000-00000000e083', 'Placeholder', 'm5-poem-one') $$,
  '22023', null, 'poems still have no chapters');
select results_eq($$ select (d.manga_doc = '{"type":"manga","pages":[],"media":[]}'::jsonb)
                     from public.work_section_drafts d where d.section_id = tests.m5_section('m5-one') $$,
  array[true], 'a new manga chapter starts with an empty page list');

select lives_ok($$ update public.work_sections set part_id = '00000000-0000-0000-0000-0000000000b1'
                   where id in (tests.m5_section('m5-one'), tests.m5_section('m5-two')) $$,
  'chapters join a part of their own work');
select throws_ok($$ update public.work_sections set part_id = '00000000-0000-0000-0000-0000000000b1'
                    where id = tests.m5_section('m5-other-one') $$,
  '23503', null, 'a chapter cannot join a part of another work');
select is((select part_id from public.work_sections where id = tests.m5_section('m5-other-one')), null,
  'parts stay optional');

select tests.authenticate_as('11111111-1111-1111-1111-111111111080', 'aal2');
select throws_ok($$ insert into public.work_parts (work_id, position, slug, title)
  values ('00000000-0000-0000-0000-00000000e081', 2, 'x', 'Placeholder') $$, '42501', null,
  'a reader cannot create parts');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal1');
select throws_ok($$ insert into public.work_parts (work_id, position, slug, title)
  values ('00000000-0000-0000-0000-00000000e081', 2, 'x', 'Placeholder') $$, '42501', null,
  'an aal1 admin cannot create parts');

-- ── 5. Saving pages; references must belong to the work ─────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select results_eq(
  $$ select outcome, new_version from public.save_manga_draft(tests.m5_section('m5-one'), 1, 'Placeholder chapter one',
       '{"type":"manga","pages":[{"id":"p1"},{"id":"p2"},{"id":"p3"}],
         "media":["00000000-0000-0000-0000-00000000f082","00000000-0000-0000-0000-00000000f084"]}'::jsonb) $$,
  $$ values ('saved'::text, 2) $$, 'pages are saved, version-checked');
select results_eq(
  $$ select outcome from public.save_manga_draft(tests.m5_section('m5-one'), 1, 'Placeholder chapter one',
       '{"type":"manga","pages":[{"id":"p9"}],"media":[]}'::jsonb) $$,
  array['conflict'], 'a stale save is a conflict, not an overwrite');
select throws_ok(
  $$ select * from public.save_manga_draft(tests.m5_section('m5-two'), 1, 'Placeholder chapter two',
       '{"type":"manga","pages":[{"id":"q1"}],"media":["00000000-0000-0000-0000-00000000f085"]}'::jsonb) $$,
  '23514', null, 'pages cannot use media of another work');
select throws_ok(
  $$ select * from public.save_manga_draft(tests.m5_section('m5-two'), 1, 'Placeholder chapter two',
       '{"type":"manga","pages":[{"id":"q1"}],"media":["00000000-0000-0000-0000-0000000000ff"]}'::jsonb) $$,
  '23514', null, 'pages cannot use media that does not exist');
select throws_ok(
  $$ select * from public.save_manga_draft(tests.m5_section('m5-two'), 1, 'Placeholder chapter two',
       '{"type":"manga","pages":{"id":"q1"}}'::jsonb) $$,
  '23514', null, 'a manga document needs a page list');
select throws_ok(
  $$ select * from public.save_manga_draft(tests.m5_section('m5-two'), 1, 'Placeholder chapter two',
       '{"type":"manga","pages":[{"id":"q1"},{"id":"q1"}],"media":[]}'::jsonb) $$,
  '23514', null, 'page ids are unique');
select throws_ok(
  $$ select * from public.save_manga_draft(tests.m5_section('m5-other-one'), 1, 'Placeholder',
       '{"type":"manga","pages":[{"id":"r1"}],"media":["00000000-0000-0000-0000-00000000f084"]}'::jsonb) $$,
  '23514', null, 'another work cannot use this work''s pages either');

-- ── 6. Visibility before publication ────────────────────────────────────────────────────
select tests.as_anon();
select results_eq($$ select id from public.media order by id $$,
  array['00000000-0000-0000-0000-00000000f087'::uuid],
  'before publication anon sees only the shared cover copy of the public poem');
select is_empty($$ select id from public.work_parts $$, 'a part with no public chapter is hidden');
select is_empty($$ select id from public.work_sections where work_id = '00000000-0000-0000-0000-00000000e081' $$,
  'draft chapters are hidden');

-- ── 7. Import confirmation bound to version and content ─────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select throws_ok($$ select public.publish_section(tests.m5_section('m5-one'), 2) $$, '22023', null,
  'pages cannot be published before the author confirms them');
select throws_ok($$ select public.confirm_manga_import(tests.m5_section('m5-one'), 1, false) $$, 'PT409', null,
  'a confirmation of an older version is refused');
select lives_ok($$ select public.confirm_manga_import(tests.m5_section('m5-one'), 2, false) $$,
  'the author confirms version 2');
select results_eq(
  $$ select import_confirmed_version, import_confirmed_sha256 = private.manga_doc_sha256(manga_doc)
     from public.work_section_drafts where section_id = tests.m5_section('m5-one') $$,
  $$ values (2, true) $$, 'the confirmation records the version and the content fingerprint');
select lives_ok($$ select public.publish_section(tests.m5_section('m5-one'), 2) $$,
  'confirmed pages are published');
select results_eq(
  $$ select s.published_manga_doc = d.manga_doc from public.work_sections s
     join public.work_section_drafts d on d.section_id = s.id where s.id = tests.m5_section('m5-one') $$,
  array[true], 'the published edition is the confirmed draft exactly');

-- Warnings must be acknowledged; any later change withdraws the confirmation.
select results_eq(
  $$ select outcome from public.save_manga_draft(tests.m5_section('m5-two'), 1, 'Placeholder chapter two',
       '{"type":"manga","pages":[{"id":"q1"}],"media":["00000000-0000-0000-0000-00000000f084"],
         "import":{"warnings":["placeholder warning"]}}'::jsonb) $$,
  array['saved'], 'a chapter with an import warning');
select throws_ok($$ select public.confirm_manga_import(tests.m5_section('m5-two'), 2, false) $$, '22023', null,
  'warnings must be acknowledged');
select lives_ok($$ select public.confirm_manga_import(tests.m5_section('m5-two'), 2, true) $$,
  'acknowledged and confirmed');
select lives_ok($$ update public.work_section_drafts
  set manga_doc = jsonb_set(manga_doc, '{pages}', '[{"id":"q1"},{"id":"q2"}]')
  where section_id = tests.m5_section('m5-two') $$, 'the pages change without a version change');
select results_eq(
  $$ select import_confirmed_version is null and import_confirmed_sha256 is null and not import_warnings_acknowledged
     from public.work_section_drafts where section_id = tests.m5_section('m5-two') $$,
  array[true], 'changing the pages withdraws the confirmation');
select throws_ok($$ select public.publish_section(tests.m5_section('m5-two'), 2) $$, '22023', null,
  'stale approval cannot publish changed pages');
select lives_ok($$ update public.work_section_drafts set import_confirmed_version = 2,
  import_confirmed_sha256 = repeat('0', 64), import_warnings_acknowledged = true
  where section_id = tests.m5_section('m5-two') $$, 'a hand-made confirmation with the wrong fingerprint');
select throws_ok($$ select public.publish_section(tests.m5_section('m5-two'), 2) $$, '22023', null,
  'a confirmation must match the content');
select lives_ok($$ select public.confirm_manga_import(tests.m5_section('m5-two'), 2, true) $$, 'confirmed again');
select results_eq(
  $$ select outcome, new_version from public.save_manga_draft(tests.m5_section('m5-two'), 2, 'Placeholder chapter two',
       '{"type":"manga","pages":[{"id":"q2"},{"id":"q1"}],"media":["00000000-0000-0000-0000-00000000f084"],
         "import":{"warnings":["placeholder warning"]}}'::jsonb) $$,
  $$ values ('saved'::text, 3) $$, 'a new version is saved');
select throws_ok($$ select public.publish_section(tests.m5_section('m5-two'), 3) $$, '22023', null,
  'a new version needs a new confirmation');

-- ── 8. Visibility after publication, unpublication and deletion ─────────────────────────
select tests.as_anon();
select results_eq($$ select id from public.media order by id $$,
  array['00000000-0000-0000-0000-00000000f082'::uuid, '00000000-0000-0000-0000-00000000f084'::uuid,
        '00000000-0000-0000-0000-00000000f087'::uuid],
  'after publication anon sees the public copies the chapter uses, never the originals');
select results_eq($$ select id from public.work_parts $$, array['00000000-0000-0000-0000-0000000000b1'::uuid],
  'a part with a public chapter is visible');
select results_eq($$ select slug from public.work_sections where work_id = '00000000-0000-0000-0000-00000000e081' $$,
  array['m5-one'], 'the other chapter of the visible part stays hidden');
select results_eq(
  $$ select published_manga_doc -> 'pages' from public.work_sections where slug = 'm5-one' $$,
  array['[{"id": "p1"}, {"id": "p2"}, {"id": "p3"}]'::jsonb], 'anon reads the published pages');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select lives_ok($$ select public.unpublish_section(tests.m5_section('m5-one')) $$, 'the chapter is unpublished');
select tests.as_anon();
select results_eq($$ select id from public.media order by id $$,
  array['00000000-0000-0000-0000-00000000f087'::uuid],
  'unpublishing hides the chapter''s media at once');
select is_empty($$ select id from public.work_parts $$, 'and its part');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select lives_ok($$ select public.publish_section(tests.m5_section('m5-one'), 2) $$, 'published again');
select lives_ok($$ select public.trash_work('00000000-0000-0000-0000-00000000e083') $$,
  'the poem with the shared cover goes to Trash');
select tests.as_anon();
select results_eq($$ select id from public.media order by id $$,
  array['00000000-0000-0000-0000-00000000f082'::uuid, '00000000-0000-0000-0000-00000000f084'::uuid],
  'Trash hides the cover copy at once');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select lives_ok($$ select public.restore_work('00000000-0000-0000-0000-00000000e083') $$, 'restored as a draft');
select tests.as_anon();
select results_eq($$ select count(*) from public.media where id = '00000000-0000-0000-0000-00000000f087' $$,
  array[0::bigint], 'a restored draft does not make its cover public');

-- ── 9. Page moves: audited, version-checked, never touching the published edition ──────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select is(public.move_manga_page(tests.m5_section('m5-one'), 'p1', 1, 2), true, 'page p1 moves down');
select is(tests.m5_pages('m5-one'), 'p2,p1,p3', 'the draft order changed');
select is(tests.m5_version('m5-one'), 3, 'a page move is a new draft version');
select results_eq(
  $$ select published_manga_doc -> 'pages' from public.work_sections where id = tests.m5_section('m5-one') $$,
  array['[{"id": "p1"}, {"id": "p2"}, {"id": "p3"}]'::jsonb], 'the published edition is untouched');
select results_eq(
  $$ select import_confirmed_version is null from public.work_section_drafts
     where section_id = tests.m5_section('m5-one') $$,
  array[true], 'reordering withdraws the confirmation');
select is(tests.m5_audits('manga.page_moved'), 1::bigint, 'one audit entry for one page move');
select results_eq(
  $$ select actor_id, entity, entity_id, meta from public.audit_log where action = 'manga.page_moved' $$,
  $$ values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080'::uuid, 'work_sections'::text, tests.m5_section('m5-one'),
             jsonb_build_object('work_id', '00000000-0000-0000-0000-00000000e081', 'page_id', 'p1',
                                'from', 1, 'to', 2, 'swapped_with', 'p2')) $$,
  'the entry records actor, chapter, page and positions only');

select is(public.move_manga_page(tests.m5_section('m5-one'), 'p3', 1, 3), false, 'the last page cannot move down');
select is(tests.m5_version('m5-one'), 3, 'a move at the end changes nothing');
select throws_ok($$ select public.move_manga_page(tests.m5_section('m5-one'), 'p2', 1, 2) $$, 'PT409', null,
  'a move based on an older version is refused');
select throws_ok($$ select public.move_manga_page(tests.m5_section('m5-one'), 'nope', 1, 3) $$, 'P0002', null,
  'an unknown page is refused');
select throws_ok($$ select public.move_manga_page(tests.m5_section('m5-one'), 'p2', 0, 3) $$, '22023', null,
  'an invalid direction is refused');
select is(tests.m5_pages('m5-one'), 'p2,p1,p3', 'refused moves leave the order alone');
select is(tests.m5_audits('manga.page_moved'), 1::bigint, 'and write no audit entry');

select results_eq(
  $$ select outcome from public.save_manga_draft(tests.m5_section('m5-one'), 3, 'Placeholder chapter one',
       '{"type":"manga","pages":[{"id":"p4"}],"media":["00000000-0000-0000-0000-00000000f084"]}'::jsonb) $$,
  array['saved'], 'the draft pages are replaced');
select results_eq(
  $$ select published_manga_doc -> 'pages' from public.work_sections where id = tests.m5_section('m5-one') $$,
  array['[{"id": "p1"}, {"id": "p2"}, {"id": "p3"}]'::jsonb], 'the published edition is still untouched');

select tests.authenticate_as('11111111-1111-1111-1111-111111111080', 'aal2');
select throws_ok($$ select public.move_manga_page(tests.m5_section('m5-one'), 'p4', -1, 4) $$, '42501', null,
  'a reader cannot move pages');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal1');
select throws_ok($$ select public.move_manga_page(tests.m5_section('m5-one'), 'p4', -1, 4) $$, '42501', null,
  'an aal1 admin cannot move pages');

-- ── 10. Chapter and collection moves (OI-30) ────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select is(public.move_section(tests.m5_section('m5-one'), 1), true, 'chapter one moves down');
select is(tests.m5_audits('section.moved'), 1::bigint, 'one audit entry for one chapter move');
select results_eq(
  $$ select actor_id, entity_id, meta from public.audit_log where action = 'section.moved' $$,
  $$ values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080'::uuid, tests.m5_section('m5-one'),
             jsonb_build_object('work_id', '00000000-0000-0000-0000-00000000e081', 'from', 1, 'to', 2,
                                'swapped_with', tests.m5_section('m5-two'))) $$,
  'the entry records the chapter, its neighbour and the positions');
select is(public.move_section(tests.m5_section('m5-one'), 1), false, 'the last chapter cannot move down');
select is(tests.m5_audits('section.moved'), 1::bigint, 'a move at the end writes nothing');
select throws_ok($$ select public.move_section(tests.m5_section('m5-one'), 2) $$, '22023', null,
  'an invalid chapter direction is refused');
-- Rollback: a failure after a successful move undoes the move and its audit entry.
select throws_ok(
  $$ do $x$ begin
       perform public.move_section(tests.m5_section('m5-one'), -1);
       raise exception 'placeholder forced failure' using errcode = 'P0001';
     end $x$ $$,
  'P0001', null, 'a transaction fails after a move');
select is(tests.m5_audits('section.moved'), 1::bigint, 'the failed transaction left no audit entry');
select results_eq($$ select position from public.work_sections where id = tests.m5_section('m5-one') $$,
  array[2], 'and no change of order');

select lives_ok($$ select public.trash_section(tests.m5_section('m5-two')) $$, 'chapter two goes to Trash');
select throws_ok($$ select public.move_section(tests.m5_section('m5-two'), 1) $$, 'P0002', null,
  'a chapter in Trash cannot move');

insert into public.collections (id, slug, lang, title)
values ('00000000-0000-0000-0000-0000000000d8', 'placeholder-m5-collection', 'en', 'Placeholder collection');
select lives_ok($$ select public.add_collection_item('00000000-0000-0000-0000-0000000000d8', '00000000-0000-0000-0000-00000000e081') $$,
  'first entry');
select lives_ok($$ select public.add_collection_item('00000000-0000-0000-0000-0000000000d8', '00000000-0000-0000-0000-00000000e082') $$,
  'second entry');
select is(public.move_collection_item('00000000-0000-0000-0000-0000000000d8', '00000000-0000-0000-0000-00000000e082', -1),
  true, 'the second entry moves up');
select results_eq(
  $$ select entity, entity_id, meta from public.audit_log where action = 'collection.item_moved' $$,
  $$ values ('collections'::text, '00000000-0000-0000-0000-0000000000d8'::uuid,
             jsonb_build_object('work_id', '00000000-0000-0000-0000-00000000e082', 'from', 2, 'to', 1,
                                'swapped_with', '00000000-0000-0000-0000-00000000e081')) $$,
  'one audit entry for one collection move');
select is(public.move_collection_item('00000000-0000-0000-0000-0000000000d8', '00000000-0000-0000-0000-00000000e082', -1),
  false, 'the first entry cannot move up');
select throws_ok($$ select public.move_collection_item('00000000-0000-0000-0000-0000000000d8', '00000000-0000-0000-0000-00000000e083', 1) $$,
  'P0002', null, 'a work outside the collection cannot move');
select is(tests.m5_audits('collection.item_moved'), 1::bigint, 'no entry for the refused or no-op moves');

select tests.authenticate_as('11111111-1111-1111-1111-111111111080', 'aal2');
select throws_ok($$ select public.move_section(tests.m5_section('m5-one'), -1) $$, '42501', null,
  'a reader cannot move chapters');
select throws_ok($$ select public.move_collection_item('00000000-0000-0000-0000-0000000000d8', '00000000-0000-0000-0000-00000000e081', -1) $$,
  '42501', null, 'a reader cannot move collection entries');
select throws_ok($$ select private.move_section_audited(tests.m5_section('m5-one'), -1) $$, '42501', null,
  'a reader cannot call the internal move helper either');
select tests.as_anon();
select throws_ok($$ select private.move_section_audited(tests.m5_section('m5-one'), -1) $$, '42501', null,
  'anon cannot call the internal move helper');

-- Fabrication: nobody, not even the aal2 admin, can write a move entry without a move.
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select throws_ok($$ select private.audit('section.moved', 'work_sections', tests.m5_section('m5-one'),
  '{"from":1,"to":2}'::jsonb) $$, '42501', null, 'the admin cannot call the audit helper');
select throws_ok($$ insert into public.audit_log (action, entity, entity_id)
  values ('section.moved', 'work_sections', gen_random_uuid()) $$, '42501', null,
  'the admin cannot insert audit entries');
select is(tests.m5_audits('section.moved'), 1::bigint, 'still exactly one chapter move entry');
select is_empty(
  $$ select id from public.audit_log where action like '%moved'
       and meta ?| array['title', 'text', 'doc', 'filename', 'slug', 'manga_doc'] $$,
  'move entries never carry titles, text or file names');

-- ── 11. References and deletion of media ────────────────────────────────────────────────
select tests.as_owner();
select throws_ok($$ update public.works set cover_media_id = '00000000-0000-0000-0000-00000000f085'
                    where id = '00000000-0000-0000-0000-00000000e081' $$,
  '23514', null, 'a work cannot use another work''s image as its cover');
select throws_ok($$ update public.works set pdf_media_id = '00000000-0000-0000-0000-00000000f083'
                    where id = '00000000-0000-0000-0000-00000000e081' $$,
  '23514', null, 'the PDF of a work must be a PDF');
select throws_ok($$ update public.works set cover_media_id = '00000000-0000-0000-0000-00000000f084'
                    where id = '00000000-0000-0000-0000-00000000e081' $$,
  '23514', null, 'a cover points to an original, not a copy');
select throws_ok($$ update public.collections set cover_media_id = '00000000-0000-0000-0000-00000000f083'
                    where id = '00000000-0000-0000-0000-0000000000d8' $$,
  '23514', null, 'a collection cover is a shared image');
select lives_ok($$ update public.collections set cover_media_id = '00000000-0000-0000-0000-00000000f086'
                   where id = '00000000-0000-0000-0000-0000000000d8' $$,
  'a shared image can be a collection cover');
select throws_ok($$ update public.work_parts set cover_media_id = '00000000-0000-0000-0000-00000000f085'
                    where id = '00000000-0000-0000-0000-0000000000b1' $$,
  '23514', null, 'a part cannot use another work''s image');
select throws_ok($$ delete from public.media where id = '00000000-0000-0000-0000-00000000f083' $$,
  '23503', null, 'an original with derived files cannot be deleted on its own');
select throws_ok($$ delete from public.media where id = '00000000-0000-0000-0000-00000000f084' $$,
  '23503', null, 'media used by pages cannot be deleted');
select throws_ok($$ delete from public.media where id = '00000000-0000-0000-0000-00000000f086' $$,
  '23503', null, 'a shared image in use cannot be deleted');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select results_eq(
  $$ select outcome from public.save_manga_draft(tests.m5_section('m5-purge-one'), 1, 'Placeholder purge chapter',
       '{"type":"manga","pages":[{"id":"z1"}],"media":["00000000-0000-0000-0000-0000000000a5"]}'::jsonb) $$,
  array['saved'], 'the manga to be deleted uses its own media');
select lives_ok($$ select public.trash_work('00000000-0000-0000-0000-00000000e084') $$, 'to Trash');
select lives_ok($$ select public.purge_work('00000000-0000-0000-0000-00000000e084', 'placeholder-m5-purge') $$,
  'permanently deleting a work also deletes its media, even media its pages used');
select tests.as_owner();
select results_eq(
  $$ select count(*) from public.media where id in ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a5') $$,
  array[0::bigint], 'its original and variant are gone');
select results_eq(
  $$ select count(*) from public.media where id::text like '00000000-0000-0000-0000-00000000f08%' $$,
  array[7::bigint], 'every other work''s media and the shared images remain');

-- ── 12. Storage paths and usage ─────────────────────────────────────────────────────────
select ok((select 'text/html' = any (allowed_mime_types) and 'image/svg+xml' = any (allowed_mime_types)
           from storage.buckets where id = 'media-private'),
  'the private bucket accepts HTML and SVG originals');
select ok((select not ('text/html' = any (allowed_mime_types)) and not ('image/svg+xml' = any (allowed_mime_types))
                  and 'application/json' = any (allowed_mime_types)
           from storage.buckets where id = 'media-public'),
  'the public bucket accepts page JSON but never HTML or SVG');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select lives_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-private', 'originals/00000000-0000-0000-0000-0000000000e1.html') $$,
  'an HTML original goes to originals/');
select lives_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-private', 'pages/' || repeat('e', 64) || '.json') $$, 'a page tree goes to pages/');
select lives_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-public', 'images/' || repeat('e', 64) || '.webp') $$, 'a public copy has a hashed name');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-private', 'pages/' || repeat('e', 64) || '.html') $$, '42501', null,
  'HTML is accepted only as an original');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-private', 'variants/00000000-0000-0000-0000-0000000000e1/800.svg') $$, '42501', null,
  'SVG is never a variant');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-private', 'originals/placeholder.png') $$, '42501', null,
  'originals are named by media id');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-public', 'images/' || repeat('e', 64) || '.html') $$, '42501', null,
  'no HTML name in the public bucket');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-public', 'originals/00000000-0000-0000-0000-0000000000e1.png') $$, '42501', null,
  'originals never go to the public bucket');
select results_eq($$ select bucket from public.media_storage_usage() order by bucket $$,
  array['avatars', 'media-private', 'media-public'], 'the admin sees storage use per bucket');

select tests.authenticate_as('11111111-1111-1111-1111-111111111080', 'aal2');
select throws_ok($$ select * from public.media_storage_usage() $$, '42501', null,
  'a reader cannot see storage use');
select tests.as_anon();
select throws_ok($$ select * from public.media_storage_usage() $$, '42501', null,
  'anon cannot see storage use');

select * from finish();
rollback;
