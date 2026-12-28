-- Phase 3 M5 · migration 10 (with security amendments AM1–AM9): media roles, privacy (OI-22),
-- publication-aware storage access, Tier 1 column privileges, parts, manga chapters, import
-- confirmation, snapshot isolation, revisions and restore, reference rules, audit (OI-30).
-- Positive and negative cases for every rule. Fabricated placeholder data only.
begin;
select no_plan();

-- ── 0. AM9: the migration's emptiness guard ─────────────────────────────────────────────
select lives_ok($$ select private.assert_media_empty() $$,
  'the guard passes while the media tables and buckets are empty');

-- ── Fixtures (as the owner) ─────────────────────────────────────────────────────────────
select tests.create_user('11111111-1111-1111-1111-111111111080', 'reader080@example.test');
select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'admin080@example.test');
select tests.make_admin('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080');

insert into public.works (id, kind, status, slug, lang, title, published_doc, published_version, published_at)
values
  ('00000000-0000-0000-0000-00000000e081', 'manga', 'published', 'placeholder-m5-manga', 'en',
   'Placeholder manga', tests.doc(), 1, now()),
  ('00000000-0000-0000-0000-00000000e082', 'manga', 'published', 'placeholder-m5-other', 'en',
   'Placeholder other manga', tests.doc(), 1, now()),
  ('00000000-0000-0000-0000-00000000e085', 'story', 'published', 'placeholder-m5-story', 'en',
   'Placeholder story', tests.doc(), 1, now());
insert into public.works (id, kind, slug, lang)
values ('00000000-0000-0000-0000-00000000e084', 'manga', 'placeholder-m5-purge', 'en');
insert into public.work_drafts (work_id, title)
values ('00000000-0000-0000-0000-00000000e081', 'Placeholder manga'),
       ('00000000-0000-0000-0000-00000000e082', 'Placeholder other manga'),
       ('00000000-0000-0000-0000-00000000e084', 'Placeholder purge manga'),
       ('00000000-0000-0000-0000-00000000e085', 'Placeholder story');
select tests.create_work('00000000-0000-0000-0000-00000000e083', 'placeholder-m5-poem');

-- Originals: f081 HTML, f083 page image and f08a cover (e081), f085 (e082), f086 shared, a4 (e084).
insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
values
  ('00000000-0000-0000-0000-00000000f081', 'html', 'original', '00000000-0000-0000-0000-00000000e081', null,
   'originals/00000000-0000-0000-0000-00000000f081.html', 'text/html', 10, repeat('1', 64)),
  ('00000000-0000-0000-0000-00000000f083', 'image', 'original', '00000000-0000-0000-0000-00000000e081', null,
   'originals/00000000-0000-0000-0000-00000000f083.png', 'image/png', 10, repeat('3', 64)),
  ('00000000-0000-0000-0000-00000000f08a', 'image', 'original', '00000000-0000-0000-0000-00000000e081', null,
   'originals/00000000-0000-0000-0000-00000000f08a.png', 'image/png', 10, repeat('a', 64)),
  ('00000000-0000-0000-0000-00000000f085', 'image', 'original', '00000000-0000-0000-0000-00000000e082', null,
   'originals/00000000-0000-0000-0000-00000000f085.png', 'image/png', 10, repeat('5', 64)),
  ('00000000-0000-0000-0000-00000000f086', 'image', 'original', null, null,
   'originals/00000000-0000-0000-0000-00000000f086.png', 'image/png', 10, repeat('6', 64)),
  ('00000000-0000-0000-0000-0000000000a4', 'image', 'original', '00000000-0000-0000-0000-00000000e084', null,
   'originals/00000000-0000-0000-0000-0000000000a4.png', 'image/png', 10, repeat('8', 64));
-- Derived: f082 page tree, f084 and f088 page images, f087 shared cover copy, f089 cover copy
-- whose stored object is (simulated) an HTML file copied under the derived name, a5 (e084).
insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
values
  ('00000000-0000-0000-0000-00000000f082', 'page_tree', 'page_tree', '00000000-0000-0000-0000-00000000e081',
   '00000000-0000-0000-0000-00000000f081', 'derived/00000000-0000-0000-0000-00000000f082.json',
   'application/json', 10, repeat('2', 64)),
  ('00000000-0000-0000-0000-00000000f084', 'image', 'variant', '00000000-0000-0000-0000-00000000e081',
   '00000000-0000-0000-0000-00000000f083', 'derived/00000000-0000-0000-0000-00000000f084.webp',
   'image/webp', 10, repeat('4', 64)),
  ('00000000-0000-0000-0000-00000000f088', 'image', 'variant', '00000000-0000-0000-0000-00000000e081',
   '00000000-0000-0000-0000-00000000f083', 'derived/00000000-0000-0000-0000-00000000f088.webp',
   'image/webp', 10, repeat('b', 64)),
  ('00000000-0000-0000-0000-00000000f087', 'image', 'variant', null,
   '00000000-0000-0000-0000-00000000f086', 'derived/00000000-0000-0000-0000-00000000f087.webp',
   'image/webp', 10, repeat('7', 64)),
  ('00000000-0000-0000-0000-00000000f089', 'image', 'variant', '00000000-0000-0000-0000-00000000e081',
   '00000000-0000-0000-0000-00000000f08a', 'derived/00000000-0000-0000-0000-00000000f089.webp',
   'image/webp', 10, repeat('c', 64)),
  ('00000000-0000-0000-0000-0000000000a5', 'image', 'variant', '00000000-0000-0000-0000-00000000e084',
   '00000000-0000-0000-0000-0000000000a4', 'derived/00000000-0000-0000-0000-0000000000a5.webp',
   'image/webp', 10, repeat('9', 64));

-- The stored objects, with the type Storage records at upload.
insert into storage.objects (bucket_id, name, metadata)
select 'media-private', m.private_path,
       jsonb_build_object('mimetype', case when m.id = '00000000-0000-0000-0000-00000000f089'
                                           then 'text/html' else m.mime end, 'size', 10)
from public.media m;

update public.works set cover_media_id = '00000000-0000-0000-0000-00000000f086'
where id = '00000000-0000-0000-0000-00000000e083';
update public.works set cover_media_id = '00000000-0000-0000-0000-00000000f08a'
where id = '00000000-0000-0000-0000-00000000e081';

insert into public.work_parts (id, work_id, position, slug, title)
values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000e081', 1,
        'part-one', 'Placeholder part one');

select throws_ok($$ select private.assert_media_empty() $$, '55000', null,
  'AM9: the migration refuses to run once media rows or media objects exist');

create function tests.m5_section(p_slug text)
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.work_sections where slug = p_slug
    and work_id in ('00000000-0000-0000-0000-00000000e081', '00000000-0000-0000-0000-00000000e082',
                    '00000000-0000-0000-0000-00000000e084', '00000000-0000-0000-0000-00000000e085');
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
create function tests.m5_published(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select published_manga_doc from public.work_sections where id = tests.m5_section(p_slug);
$$;
create function tests.m5_audits(p_action text)
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.audit_log where action = p_action;
$$;
create function tests.m5_revisions(p_slug text, p_reason text)
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.work_revisions
  where section_id = tests.m5_section(p_slug) and reason = p_reason;
$$;
-- The first manual save of chapter one (pages p1, p2, p3).
create function tests.m5_first_revision()
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.work_revisions
  where section_id = tests.m5_section('m5-one') and reason = 'manual'
    and manga_doc -> 'pages' = '[{"id":"p1"},{"id":"p2"},{"id":"p3"}]'::jsonb;
$$;
grant execute on all functions in schema tests to anon, authenticated;

-- ── 1. Structure ────────────────────────────────────────────────────────────────────────
select hasnt_table('public', 'manga_pages', 'manga_pages is gone (pages live in chapter documents)');
select is_empty($$ select p.proname from pg_proc p where strpos(p.prosrc, 'manga_pages') > 0 $$,
  'no function refers to manga_pages');
select is_empty($$ select viewname from pg_views where schemaname = 'public' $$,
  'no view in public (none can expose private media columns)');
select hasnt_column('public', 'media', 'public_path', 'AM1: media has no public path any more');
select has_table('public', 'work_parts', 'work_parts exists');
select ok(enum_range(null::public.media_kind)::text[] @> array['html', 'svg', 'page_tree'],
  'media kinds include html, svg and page_tree');
select has_column('public', 'work_section_drafts', 'manga_doc', 'drafts have a manga document');
select has_column('public', 'work_sections', 'published_manga_doc', 'chapters have a published manga edition');
select col_is_null('public', 'work_revisions', 'doc', 'AM7: a manga revision has no text document');

-- ── 2. Media rules (metadata and paths) ─────────────────────────────────────────────────
select throws_ok($$ insert into public.media (id, kind, role, work_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c2', 'image', 'original', '00000000-0000-0000-0000-00000000e081',
          'derived/00000000-0000-0000-0000-0000000000c2.png', 'image/png', 1, repeat('a', 64)) $$,
  '23514', null, 'an original lives under originals/, never beside the servable files');
select throws_ok($$ insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c3', 'html', 'variant', '00000000-0000-0000-0000-00000000e081',
          '00000000-0000-0000-0000-00000000f081',
          'derived/00000000-0000-0000-0000-0000000000c3.html', 'text/html', 1, repeat('a', 64)) $$,
  '23514', null, 'HTML cannot be a derived file');
select throws_ok($$ insert into public.media (id, kind, role, work_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c4', 'image', 'variant', '00000000-0000-0000-0000-00000000e081',
          'derived/00000000-0000-0000-0000-0000000000c4.webp', 'image/webp', 1, repeat('a', 64)) $$,
  '23514', null, 'a variant needs its original');
select throws_ok($$ insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c5', 'image', 'original', '00000000-0000-0000-0000-00000000e081',
          '00000000-0000-0000-0000-00000000f083',
          'originals/00000000-0000-0000-0000-0000000000c5.png', 'image/png', 1, repeat('a', 64)) $$,
  '23514', null, 'an original has no original');
select throws_ok($$ insert into public.media (id, kind, role, work_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c6', 'image', 'original', '00000000-0000-0000-0000-00000000e081',
          'originals/placeholder.png', 'image/png', 1, repeat('a', 64)) $$,
  '23514', null, 'an original is named by its own id');
select throws_ok($$ insert into public.media (id, kind, role, work_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c7', 'image', 'original', '00000000-0000-0000-0000-00000000e081',
          'originals/00000000-0000-0000-0000-0000000000c7.html', 'image/png', 1, repeat('a', 64)) $$,
  '23514', null, 'the file extension matches the MIME type');
select throws_ok($$ insert into public.media (id, kind, role, work_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c8', 'image', 'original', '00000000-0000-0000-0000-00000000e081',
          'originals/00000000-0000-0000-0000-0000000000c8.html', 'text/html', 1, repeat('a', 64)) $$,
  '23514', null, 'kind and MIME type must agree');
select throws_ok($$ insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000c9', 'image', 'variant', '00000000-0000-0000-0000-00000000e082',
          '00000000-0000-0000-0000-00000000f083', 'derived/00000000-0000-0000-0000-0000000000c9.webp',
          'image/webp', 1, repeat('a', 64)) $$,
  '23514', null, 'a variant belongs to the work of its original');
select throws_ok($$ insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-0000000000ca', 'page_tree', 'page_tree', '00000000-0000-0000-0000-00000000e081',
          '00000000-0000-0000-0000-00000000f083', 'derived/00000000-0000-0000-0000-0000000000ca.json',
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
  has_column_privilege('anon', 'public.media', 'id', 'select')
  and has_column_privilege('anon', 'public.media', 'alt_text_ne', 'select')
  and has_column_privilege('anon', 'public.media', 'width', 'select')
  and has_column_privilege('authenticated', 'public.media', 'mime', 'select'),
  'the public metadata stays readable');
select is_empty(
  $$ select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
       and strpos(p.prosrc, 'private_path') > 0 $$,
  'no public function returns private media paths');

select tests.as_anon();
select throws_ok($$ select private_path from public.media $$, '42501', null,
  'OI-22: anon cannot read media paths');
select throws_ok($$ select * from public.media $$, '42501', null,
  'OI-22: anon cannot select every column');
select lives_ok($$ select id, kind, role, mime, bytes, width, height, alt_text_en from public.media $$,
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

-- ── 4. Tier 1: no direct API write to protected columns, even for the aal2 admin ────────
select throws_ok($$ update public.media set work_id = '00000000-0000-0000-0000-00000000e082'
                    where id = '00000000-0000-0000-0000-00000000f083' $$, '42501', null,
  'F3: the admin cannot move media to another work');
select throws_ok($$ update public.media set role = 'variant' where id = '00000000-0000-0000-0000-00000000f083' $$,
  '42501', null, 'F3: the admin cannot change a file''s role');
select throws_ok($$ update public.media set private_path = 'derived/00000000-0000-0000-0000-00000000f083.png'
                    where id = '00000000-0000-0000-0000-00000000f083' $$, '42501', null,
  'F3: the admin cannot change a file''s path');
select throws_ok($$ update public.media set sha256 = repeat('0', 64), mime = 'image/webp'
                    where id = '00000000-0000-0000-0000-00000000f083' $$, '42501', null,
  'F3: the admin cannot change a file''s fingerprint or type');
select throws_ok($$ update public.media set original_id = '00000000-0000-0000-0000-00000000f08a'
                    where id = '00000000-0000-0000-0000-00000000f084' $$, '42501', null,
  'F3: the admin cannot re-attach a derived file to another original');
select results_eq($$ update public.media set alt_text_en = 'Placeholder alt text'
                     where id = '00000000-0000-0000-0000-00000000f084' returning id $$,
  array['00000000-0000-0000-0000-00000000f084'::uuid], 'alt texts stay editable');
select throws_ok($$ update public.work_parts set work_id = '00000000-0000-0000-0000-00000000e082'
                    where id = '00000000-0000-0000-0000-0000000000b1' $$, '42501', null,
  'F8: a part cannot be moved to another work');
select ok(
  not has_column_privilege('authenticated', 'public.work_sections', 'work_id', 'update')
  and not has_column_privilege('authenticated', 'public.work_sections', 'published_manga_doc', 'update')
  and not has_column_privilege('authenticated', 'public.work_sections', 'published_manga_doc', 'insert')
  and not has_column_privilege('authenticated', 'public.work_section_drafts', 'section_id', 'update')
  and not has_column_privilege('authenticated', 'public.work_section_drafts', 'import_confirmed_version', 'insert')
  and not has_column_privilege('authenticated', 'public.work_section_drafts', 'import_confirmed_version', 'update')
  and not has_column_privilege('authenticated', 'public.work_section_drafts', 'import_confirmed_sha256', 'update')
  and not has_column_privilege('authenticated', 'public.work_section_drafts', 'import_warnings_acknowledged', 'update')
  and not has_column_privilege('authenticated', 'public.work_section_drafts', 'import_confirmed_by', 'update')
  and not has_column_privilege('authenticated', 'public.work_section_drafts', 'import_confirmed_at', 'update')
  and not has_column_privilege('authenticated', 'public.media', 'work_id', 'update')
  and not has_column_privilege('authenticated', 'public.work_parts', 'work_id', 'update'),
  'Tier 1: protected columns have no insert or update right for the application roles');

-- ── 5. Chapters and parts ───────────────────────────────────────────────────────────────
select lives_ok($$ select public.create_section('00000000-0000-0000-0000-00000000e081', 'Placeholder chapter one', 'm5-one') $$,
  'manga works have chapters');
select lives_ok($$ select public.create_section('00000000-0000-0000-0000-00000000e081', 'Placeholder chapter two', 'm5-two') $$,
  'a second chapter');
select lives_ok($$ select public.create_section('00000000-0000-0000-0000-00000000e082', 'Placeholder other chapter', 'm5-other-one') $$,
  'a chapter of the other manga');
select lives_ok($$ select public.create_section('00000000-0000-0000-0000-00000000e084', 'Placeholder purge chapter', 'm5-purge-one') $$,
  'a chapter of the manga to be deleted');
select lives_ok($$ select public.create_section('00000000-0000-0000-0000-00000000e085', 'Placeholder story chapter', 'm5-story-one') $$,
  'a story chapter');
select throws_ok($$ select public.create_section('00000000-0000-0000-0000-00000000e083', 'Placeholder', 'm5-poem-one') $$,
  '22023', null, 'poems still have no chapters');
select results_eq($$ select (d.manga_doc = '{"type":"manga","pages":[],"media":[]}'::jsonb)
                     from public.work_section_drafts d where d.section_id = tests.m5_section('m5-one') $$,
  array[true], 'a new manga chapter starts with an empty page list');
select results_eq($$ select d.manga_doc is null
                     from public.work_section_drafts d where d.section_id = tests.m5_section('m5-story-one') $$,
  array[true], 'a new story chapter has no page list');

select throws_ok($$ update public.work_sections set work_id = '00000000-0000-0000-0000-00000000e082'
                    where id = tests.m5_section('m5-one') $$, '42501', null,
  'F8: a chapter cannot be moved to another work');
select throws_ok($$ update public.work_section_drafts set section_id = tests.m5_section('m5-other-one')
                    where section_id = tests.m5_section('m5-one') $$, '42501', null,
  'F8: a draft cannot be moved to another chapter');
select throws_ok($$ insert into public.work_sections (work_id, position, slug, status, title, published_at, published_manga_doc)
  values ('00000000-0000-0000-0000-00000000e081', 9, 'm5-forged', 'published', 'Placeholder', now(),
          '{"type":"manga","pages":[{"id":"x"}],"media":[]}') $$, '42501', null,
  'F1: a published manga edition cannot be inserted directly');

-- M6 (OI-33): a chapter's part and cover change only through set_chapter_details.
select lives_ok($$ select public.set_chapter_details('00000000-0000-0000-0000-00000000e081', tests.m5_section('m5-one'),
                     '00000000-0000-0000-0000-0000000000b1', null);
                   select public.set_chapter_details('00000000-0000-0000-0000-00000000e081', tests.m5_section('m5-two'),
                     '00000000-0000-0000-0000-0000000000b1', null) $$,
  'chapters join a part of their own work');
select throws_ok($$ select public.set_chapter_details('00000000-0000-0000-0000-00000000e082', tests.m5_section('m5-other-one'),
                      '00000000-0000-0000-0000-0000000000b1', null) $$,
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

-- ── 6. Saving pages; references; text and pages never mix (F6, F7) ──────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select results_eq(
  $$ select outcome, new_version from public.save_manga_draft(tests.m5_section('m5-one'), 1, 'Placeholder chapter one',
       '{"type":"manga","pages":[{"id":"p1"},{"id":"p2"},{"id":"p3"}],
         "media":["00000000-0000-0000-0000-00000000f082","00000000-0000-0000-0000-00000000f084"],
         "import":{"warnings":[],"source":"placeholder-source.html"}}'::jsonb) $$,
  $$ values ('saved'::text, 2) $$, 'pages are saved, version-checked');
select results_eq(
  $$ select outcome from public.save_manga_draft(tests.m5_section('m5-one'), 1, 'Placeholder chapter one',
       '{"type":"manga","pages":[{"id":"p9"}],"media":[]}'::jsonb) $$,
  array['conflict'], 'a stale save is a conflict, not an overwrite');
select results_eq(
  $$ select doc is null and manga_doc is not null and reason = 'manual' from public.work_revisions
     where section_id = tests.m5_section('m5-one') $$,
  array[true], 'a manga save keeps a pages-only revision');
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
select throws_ok(
  $$ select * from public.save_section_draft(tests.m5_section('m5-one'), 2, 'Placeholder chapter one',
       tests.doc('Placeholder text.'), 'manual') $$,
  '22023', null, 'F6: text cannot be saved into a manga chapter');
select is(tests.m5_version('m5-one'), 2, 'and the refused save changed nothing');
select throws_ok(
  $$ select * from public.save_manga_draft(tests.m5_section('m5-story-one'), 1, 'Placeholder',
       '{"type":"manga","pages":[],"media":[]}'::jsonb) $$,
  '22023', null, 'story chapters have no pages');
select throws_ok(
  $$ update public.work_section_drafts set manga_doc = '{"type":"manga","pages":[],"media":[]}'
     where section_id = tests.m5_section('m5-story-one') $$,
  '22023', null, 'F6: not even by a direct write');
select throws_ok(
  $$ update public.work_section_drafts set doc = tests.doc('Placeholder text.')
     where section_id = tests.m5_section('m5-one') $$,
  '22023', null, 'F6: nor text into a manga draft by a direct write');

-- Revisions are written only by functions (M6); their database checks hold for every role.
select tests.as_owner();
select throws_ok(
  $$ insert into public.work_revisions (work_id, section_id, title, manga_doc, reason)
     values ('00000000-0000-0000-0000-00000000e081', tests.m5_section('m5-one'), 'Placeholder',
             '{"type":"manga","pages":[{"id":"z"}],"media":["00000000-0000-0000-0000-00000000f085"]}', 'manual') $$,
  '23514', null, 'F7: a revision cannot list another work''s media');
select throws_ok(
  $$ insert into public.work_revisions (work_id, section_id, title, reason)
     values ('00000000-0000-0000-0000-00000000e081', tests.m5_section('m5-one'), 'Placeholder', 'manual') $$,
  '23514', null, 'a revision has text or pages');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');

-- ── 7. Visibility and storage before publication ────────────────────────────────────────
select tests.as_anon();
select results_eq($$ select id from public.media order by id $$,
  array['00000000-0000-0000-0000-00000000f087'::uuid, '00000000-0000-0000-0000-00000000f089'::uuid],
  'before publication anon sees only the processed covers of public works');
select results_eq($$ select name from storage.objects order by name $$,
  array['derived/00000000-0000-0000-0000-00000000f087.webp'],
  'storage: only the shared cover copy is readable (no original, no draft page, not HTML under a derived name)');
select is_empty($$ select id from public.work_parts $$, 'a part with no public chapter is hidden');
select is_empty($$ select id from public.work_sections where work_id = '00000000-0000-0000-0000-00000000e081' $$,
  'draft chapters are hidden');

-- ── 8. Import confirmation bound to version, content, actor and time ────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select throws_ok($$ select public.publish_section(tests.m5_section('m5-one'), 2) $$, '22023', null,
  'pages cannot be published before the author confirms them');
select throws_ok($$ update public.work_section_drafts set import_confirmed_version = 2,
                    import_confirmed_sha256 = private.manga_doc_sha256(manga_doc)
                    where section_id = tests.m5_section('m5-one') $$, '42501', null,
  'F2: the admin cannot write a confirmation directly, even with the right fingerprint');
select throws_ok($$ select public.confirm_manga_import(tests.m5_section('m5-one'), 1, false) $$, 'PT409', null,
  'a confirmation of an older version is refused');
select lives_ok($$ select public.confirm_manga_import(tests.m5_section('m5-one'), 2, false) $$,
  'the author confirms version 2');
select results_eq(
  $$ select import_confirmed_version, import_confirmed_sha256 = private.manga_doc_sha256(manga_doc),
            import_confirmed_by, import_confirmed_at is not null
     from public.work_section_drafts where section_id = tests.m5_section('m5-one') $$,
  $$ values (2, true, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080'::uuid, true) $$,
  'the confirmation records version, fingerprint, actor and time');
select results_eq(
  $$ select actor_id, entity_id, meta - 'sha256', meta ->> 'sha256' ~ '^[0-9a-f]{64}$'
     from public.audit_log where action = 'manga.import_confirmed' $$,
  $$ values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080'::uuid, tests.m5_section('m5-one'),
             jsonb_build_object('work_id', '00000000-0000-0000-0000-00000000e081'::uuid, 'version', 2, 'warnings', 0),
             true) $$,
  'and is audited');

-- R3/F11: every listed file must be a derived file with a stored object of the right type.
select lives_ok(
  $$ select public.save_manga_draft(tests.m5_section('m5-two'), 1, 'Placeholder chapter two',
       '{"type":"manga","pages":[{"id":"q1"}],"media":["00000000-0000-0000-0000-00000000f089"]}'::jsonb) $$,
  'a chapter whose page file is an HTML object stored under an image name');
select lives_ok($$ select public.confirm_manga_import(tests.m5_section('m5-two'), 2, false) $$, 'confirmed');
select throws_ok($$ select public.publish_section(tests.m5_section('m5-two'), 2) $$, '22023', null,
  'R3/F11: a page whose stored object has the wrong type cannot be published');
select lives_ok(
  $$ select public.save_manga_draft(tests.m5_section('m5-two'), 2, 'Placeholder chapter two',
       '{"type":"manga","pages":[{"id":"q1"}],"media":["00000000-0000-0000-0000-00000000f083"]}'::jsonb) $$,
  'a chapter listing an original');
select lives_ok($$ select public.confirm_manga_import(tests.m5_section('m5-two'), 3, false) $$, 'confirmed');
select throws_ok($$ select public.publish_section(tests.m5_section('m5-two'), 3) $$, '22023', null,
  'R3: originals are never part of a published edition');

select lives_ok($$ select public.publish_section(tests.m5_section('m5-one'), 2) $$,
  'confirmed pages are published');
select results_eq(
  $$ select tests.m5_published('m5-one') = d.manga_doc - 'import', tests.m5_published('m5-one') ? 'import'
     from public.work_section_drafts d where d.section_id = tests.m5_section('m5-one') $$,
  $$ values (true, false) $$,
  'F4: the published edition is the confirmed draft without its import details');

-- Warnings must be acknowledged; any later change withdraws the confirmation.
select results_eq(
  $$ select outcome from public.save_manga_draft(tests.m5_section('m5-two'), 3, 'Placeholder chapter two',
       '{"type":"manga","pages":[{"id":"q1"}],"media":["00000000-0000-0000-0000-00000000f084"],
         "import":{"warnings":["placeholder warning"]}}'::jsonb) $$,
  array['saved'], 'a chapter with an import warning');
select throws_ok($$ select public.confirm_manga_import(tests.m5_section('m5-two'), 4, false) $$, '22023', null,
  'warnings must be acknowledged');
select lives_ok($$ select public.confirm_manga_import(tests.m5_section('m5-two'), 4, true) $$,
  'acknowledged and confirmed');
select lives_ok($$ update public.work_section_drafts
  set manga_doc = jsonb_set(manga_doc, '{pages}', '[{"id":"q1"},{"id":"q2"}]')
  where section_id = tests.m5_section('m5-two') $$, 'the pages change without a version change');
select results_eq(
  $$ select import_confirmed_version is null and import_confirmed_sha256 is null
            and not import_warnings_acknowledged and import_confirmed_by is null
     from public.work_section_drafts where section_id = tests.m5_section('m5-two') $$,
  array[true], 'changing the pages withdraws the confirmation');
select throws_ok($$ select public.publish_section(tests.m5_section('m5-two'), 4) $$, '22023', null,
  'stale approval cannot publish changed pages');

-- F2 on insert: a new draft row never starts confirmed, whoever writes it.
select tests.as_owner();
insert into public.work_sections (id, work_id, position, slug, status)
values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000e082', 5, 'm5-insert', 'draft');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select throws_ok(
  $$ insert into public.work_section_drafts (section_id, title, manga_doc, import_confirmed_version,
                                            import_confirmed_sha256, import_warnings_acknowledged)
     values ('00000000-0000-0000-0000-0000000000d1', 'Placeholder', '{"type":"manga","pages":[{"id":"i1"}],"media":[]}',
             1, private.manga_doc_sha256('{"type":"manga","pages":[{"id":"i1"}],"media":[]}'), true) $$,
  '42501', null, 'F2: the admin cannot insert a confirmed draft');
select tests.as_owner();
insert into public.work_section_drafts (section_id, title, manga_doc, import_confirmed_version,
                                        import_confirmed_sha256, import_warnings_acknowledged)
values ('00000000-0000-0000-0000-0000000000d1', 'Placeholder', '{"type":"manga","pages":[{"id":"i1"}],"media":[]}',
        1, private.manga_doc_sha256('{"type":"manga","pages":[{"id":"i1"}],"media":[]}'), true);
select results_eq(
  $$ select import_confirmed_version is null and import_confirmed_sha256 is null and not import_warnings_acknowledged
     from public.work_section_drafts where section_id = '00000000-0000-0000-0000-0000000000d1' $$,
  array[true], 'F2: even an owner-inserted draft starts unconfirmed');

-- ── 9. Storage after publication; draft replacement; republication; unpublish; Trash ───
select tests.as_anon();
select results_eq($$ select id from public.media order by id $$,
  array['00000000-0000-0000-0000-00000000f082'::uuid, '00000000-0000-0000-0000-00000000f084'::uuid,
        '00000000-0000-0000-0000-00000000f087'::uuid, '00000000-0000-0000-0000-00000000f089'::uuid],
  'after publication anon sees the processed files the chapter uses, never the originals');
select results_eq($$ select name from storage.objects order by name $$,
  array['derived/00000000-0000-0000-0000-00000000f082.json', 'derived/00000000-0000-0000-0000-00000000f084.webp',
        'derived/00000000-0000-0000-0000-00000000f087.webp'],
  'storage: the published pages become readable');
select is_empty($$ select name from storage.objects where name like 'originals/%' $$,
  'storage: no original is ever readable by anon');
select results_eq($$ select id from public.work_parts $$, array['00000000-0000-0000-0000-0000000000b1'::uuid],
  'a part with a public chapter is visible');
select results_eq($$ select slug from public.work_sections where work_id = '00000000-0000-0000-0000-00000000e081' $$,
  array['m5-one'], 'the other chapter of the visible part stays hidden');
select results_eq(
  $$ select published_manga_doc -> 'pages', published_manga_doc ? 'import' from public.work_sections where slug = 'm5-one' $$,
  $$ values ('[{"id": "p1"}, {"id": "p2"}, {"id": "p3"}]'::jsonb, false) $$,
  'anon reads the published pages, without import details');

select tests.authenticate_as('11111111-1111-1111-1111-111111111080', 'aal2');
select results_eq($$ select name from storage.objects order by name $$,
  array['derived/00000000-0000-0000-0000-00000000f082.json', 'derived/00000000-0000-0000-0000-00000000f084.webp',
        'derived/00000000-0000-0000-0000-00000000f087.webp'],
  'storage: a reader gets exactly what anon gets');

-- A draft-only replacement does not change what readers get.
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select results_eq(
  $$ select outcome from public.save_manga_draft(tests.m5_section('m5-one'), 2, 'Placeholder chapter one',
       '{"type":"manga","pages":[{"id":"p4"}],"media":["00000000-0000-0000-0000-00000000f088"]}'::jsonb) $$,
  array['saved'], 'the draft pages are replaced with a new file (version 3)');
select throws_ok($$ update public.work_sections set published_manga_doc = '{"type":"manga","pages":[],"media":[]}'
                    where id = tests.m5_section('m5-one') $$, '42501', null,
  'F1: the admin cannot replace the published edition directly');
select tests.as_anon();
select results_eq($$ select name from storage.objects order by name $$,
  array['derived/00000000-0000-0000-0000-00000000f082.json', 'derived/00000000-0000-0000-0000-00000000f084.webp',
        'derived/00000000-0000-0000-0000-00000000f087.webp'],
  'storage: the new draft file is not readable; the published files still are');
select results_eq($$ select published_manga_doc -> 'pages' from public.work_sections where slug = 'm5-one' $$,
  array['[{"id": "p1"}, {"id": "p2"}, {"id": "p3"}]'::jsonb], 'the published edition is unchanged');

-- Republishing while published: a new edition, audited; the old files stop being readable.
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select lives_ok($$ select public.confirm_manga_import(tests.m5_section('m5-one'), 3, false) $$, 'version 3 confirmed');
select lives_ok($$ select public.publish_section(tests.m5_section('m5-one'), 3) $$, 'and published over version 2');
select is(tests.m5_audits('section.republished'), 1::bigint, 'F1: a new published manga edition is audited');
select tests.as_anon();
select results_eq($$ select name from storage.objects order by name $$,
  array['derived/00000000-0000-0000-0000-00000000f087.webp', 'derived/00000000-0000-0000-0000-00000000f088.webp'],
  'storage: only the current edition''s file is readable');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select lives_ok($$ select public.unpublish_section(tests.m5_section('m5-one')) $$, 'the chapter is unpublished');
select tests.as_anon();
select results_eq($$ select id from public.media order by id $$,
  array['00000000-0000-0000-0000-00000000f087'::uuid, '00000000-0000-0000-0000-00000000f089'::uuid],
  'unpublishing hides the chapter''s media rows at once');
select results_eq($$ select name from storage.objects order by name $$,
  array['derived/00000000-0000-0000-0000-00000000f087.webp'],
  'storage: and refuses its files at once, though the objects still exist');
select is_empty($$ select id from public.work_parts $$, 'and hides its part');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select lives_ok($$ select public.publish_section(tests.m5_section('m5-one'), 3) $$, 'published again');
select is(tests.m5_audits('section.status'), 3::bigint, 'publish, unpublish and publish again are audited');
select tests.as_anon();
select results_eq($$ select name from storage.objects order by name $$,
  array['derived/00000000-0000-0000-0000-00000000f087.webp', 'derived/00000000-0000-0000-0000-00000000f088.webp'],
  'storage: readable again');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select lives_ok($$ select public.trash_work('00000000-0000-0000-0000-00000000e083') $$,
  'the poem with the shared cover goes to Trash');
select tests.as_anon();
select results_eq($$ select name from storage.objects order by name $$,
  array['derived/00000000-0000-0000-0000-00000000f088.webp'],
  'storage: Trash refuses the cover file at once');
select results_eq($$ select count(*) from public.media where id = '00000000-0000-0000-0000-00000000f087' $$,
  array[0::bigint], 'and hides its media row');

-- ── 10. Page moves: audited, version-checked, never touching the published edition ─────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select results_eq(
  $$ select outcome from public.save_manga_draft(tests.m5_section('m5-one'), 3, 'Placeholder chapter one',
       '{"type":"manga","pages":[{"id":"p4"},{"id":"p5"},{"id":"p6"}],"media":["00000000-0000-0000-0000-00000000f088"]}'::jsonb) $$,
  array['saved'], 'three draft pages (version 4)');
select is(tests.m5_audits('manga.pages_reordered'), 0::bigint, 'adding pages is not a reorder');
select is(public.move_manga_page(tests.m5_section('m5-one'), 'p4', 1, 4), true, 'page p4 moves down');
select is(tests.m5_pages('m5-one'), 'p5,p4,p6', 'the draft order changed');
select is(tests.m5_version('m5-one'), 5, 'a page move is a new draft version');
select is(tests.m5_published('m5-one') -> 'pages', '[{"id": "p4"}]'::jsonb, 'the published edition is untouched');
select results_eq(
  $$ select import_confirmed_version is null from public.work_section_drafts
     where section_id = tests.m5_section('m5-one') $$,
  array[true], 'reordering withdraws the confirmation');
select is(tests.m5_audits('manga.page_moved'), 1::bigint, 'one audit entry for one page move');
select is(tests.m5_audits('manga.pages_reordered'), 0::bigint, 'and no second, less precise entry');
select results_eq(
  $$ select actor_id, entity, entity_id, meta from public.audit_log where action = 'manga.page_moved' $$,
  $$ values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080'::uuid, 'work_sections'::text, tests.m5_section('m5-one'),
             jsonb_build_object('work_id', '00000000-0000-0000-0000-00000000e081'::uuid, 'page_id', 'p4',
                                'from', 1, 'to', 2, 'swapped_with', 'p5')) $$,
  'the entry records actor, chapter, page and positions only');

select is(public.move_manga_page(tests.m5_section('m5-one'), 'p6', 1, 5), false, 'the last page cannot move down');
select is(tests.m5_version('m5-one'), 5, 'a move at the end changes nothing');
select throws_ok($$ select public.move_manga_page(tests.m5_section('m5-one'), 'p5', 1, 4) $$, 'PT409', null,
  'a move based on an older version is refused');
select throws_ok($$ select public.move_manga_page(tests.m5_section('m5-one'), 'nope', 1, 5) $$, 'P0002', null,
  'an unknown page is refused');
select throws_ok($$ select public.move_manga_page(tests.m5_section('m5-one'), 'p5', 0, 5) $$, '22023', null,
  'an invalid direction is refused');
select is(tests.m5_pages('m5-one'), 'p5,p4,p6', 'refused moves leave the order alone');
select is(tests.m5_audits('manga.page_moved'), 1::bigint, 'and write no audit entry');

-- F10: a whole-document save that reorders pages is audited too.
select results_eq(
  $$ select outcome from public.save_manga_draft(tests.m5_section('m5-one'), 5, 'Placeholder chapter one',
       '{"type":"manga","pages":[{"id":"p6"},{"id":"p5"},{"id":"p4"}],"media":["00000000-0000-0000-0000-00000000f088"]}'::jsonb) $$,
  array['saved'], 'a save that reverses the pages (version 6)');
select results_eq(
  $$ select entity_id, meta from public.audit_log where action = 'manga.pages_reordered' $$,
  $$ values (tests.m5_section('m5-one'),
             jsonb_build_object('work_id', '00000000-0000-0000-0000-00000000e081'::uuid, 'version', 6)) $$,
  'F10: the reorder is audited with the new version');

select tests.authenticate_as('11111111-1111-1111-1111-111111111080', 'aal2');
select throws_ok($$ select public.move_manga_page(tests.m5_section('m5-one'), 'p4', -1, 6) $$, '42501', null,
  'a reader cannot move pages');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal1');
select throws_ok($$ select public.move_manga_page(tests.m5_section('m5-one'), 'p4', -1, 6) $$, '42501', null,
  'an aal1 admin cannot move pages');

-- ── 11. Restoring a manga revision (AM7) ────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select isnt(tests.m5_first_revision(), null, 'the first saved pages are kept as a revision');
select results_eq(
  $$ select outcome from public.restore_section_revision(tests.m5_section('m5-one'), tests.m5_first_revision(), 5) $$,
  array['conflict'], 'a restore based on an older version is a conflict');
select is(tests.m5_revisions('m5-one', 'before_restore'), 0::bigint, 'and writes nothing');
select results_eq(
  $$ select outcome, new_version from public.restore_section_revision(tests.m5_section('m5-one'),
       tests.m5_first_revision(), 6) $$,
  $$ values ('restored'::text, 7) $$, 'the revision is restored into the draft');
select is(tests.m5_pages('m5-one'), 'p1,p2,p3', 'the draft has the revision''s pages');
select is(tests.m5_published('m5-one') -> 'pages', '[{"id": "p4"}]'::jsonb,
  'the published edition is unchanged');
select results_eq(
  $$ select doc is null, manga_doc -> 'pages' from public.work_revisions
     where section_id = tests.m5_section('m5-one') and reason = 'before_restore' $$,
  $$ values (true, '[{"id": "p6"}, {"id": "p5"}, {"id": "p4"}]'::jsonb) $$,
  'the previous draft pages are kept as before_restore');
select results_eq(
  $$ select import_confirmed_version is null and import_confirmed_by is null
     from public.work_section_drafts where section_id = tests.m5_section('m5-one') $$,
  array[true], 'a restore withdraws any confirmation');

select tests.as_owner();
insert into public.work_revisions (id, work_id, section_id, title, doc, reason)
values ('00000000-0000-0000-0000-0000000000e9', '00000000-0000-0000-0000-00000000e081',
        tests.m5_section('m5-one'), 'Placeholder', tests.doc('Placeholder text.'), 'manual');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select throws_ok(
  $$ select * from public.restore_section_revision(tests.m5_section('m5-one'),
       '00000000-0000-0000-0000-0000000000e9', 7) $$,
  '22023', null, 'a text revision cannot be restored into a manga chapter');
select is(tests.m5_version('m5-one'), 7, 'the refused restore changed nothing');
select is(tests.m5_revisions('m5-one', 'before_restore'), 1::bigint, 'and kept no extra revision');
select is(tests.m5_audits('manga.pages_reordered'), 1::bigint, 'restoring other pages is not a reorder');

select tests.as_owner();
insert into public.work_revisions (id, work_id, section_id, title, manga_doc, reason)
values ('00000000-0000-0000-0000-0000000000ea', '00000000-0000-0000-0000-00000000e085',
        tests.m5_section('m5-story-one'), 'Placeholder', '{"type":"manga","pages":[],"media":[]}', 'manual');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select throws_ok(
  $$ select * from public.restore_section_revision(tests.m5_section('m5-story-one'),
       '00000000-0000-0000-0000-0000000000ea', 1) $$,
  '22023', null, 'a revision without text cannot be restored into a story chapter');

select tests.authenticate_as('11111111-1111-1111-1111-111111111080', 'aal2');
select throws_ok($$ select * from public.restore_section_revision(tests.m5_section('m5-one'),
                    tests.m5_first_revision(), 7) $$, '42501', null,
  'a reader cannot restore revisions');

-- ── 12. Chapter and collection moves (OI-30) and audit integrity ────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select is(public.move_section(tests.m5_section('m5-one'), 1), true, 'chapter one moves down');
select is(tests.m5_audits('section.moved'), 1::bigint, 'one audit entry for one chapter move');
select results_eq(
  $$ select actor_id, entity_id, meta from public.audit_log where action = 'section.moved' $$,
  $$ values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080'::uuid, tests.m5_section('m5-one'),
             jsonb_build_object('work_id', '00000000-0000-0000-0000-00000000e081'::uuid, 'from', 1, 'to', 2,
                                'swapped_with', tests.m5_section('m5-two'))) $$,
  'the entry records the chapter, its neighbour and the positions');
select is(public.move_section(tests.m5_section('m5-one'), 1), false, 'the last chapter cannot move down');
select is(tests.m5_audits('section.moved'), 1::bigint, 'a move at the end writes nothing');
select throws_ok($$ select public.move_section(tests.m5_section('m5-one'), 2) $$, '22023', null,
  'an invalid chapter direction is refused');
-- Transactional failure: a failure after a successful move undoes the move and its entry.
select throws_ok(
  $$ do $x$ begin
       perform public.move_section(tests.m5_section('m5-one'), -1);
       raise exception 'placeholder forced failure' using errcode = 'P0001';
     end $x$ $$,
  'P0001', null, 'a transaction fails after a move');
select is(tests.m5_audits('section.moved'), 1::bigint, 'the failed transaction left no audit entry');
select results_eq($$ select position from public.work_sections where id = tests.m5_section('m5-one') $$,
  array[2], 'and no change of order');
-- The same for a page move.
select throws_ok(
  $$ do $x$ begin
       perform public.move_manga_page(tests.m5_section('m5-one'), 'p1', 1, 7);
       raise exception 'placeholder forced failure' using errcode = 'P0001';
     end $x$ $$,
  'P0001', null, 'a transaction fails after a page move');
select is(tests.m5_audits('manga.page_moved'), 1::bigint, 'the failed page move left no audit entry');
select is(tests.m5_pages('m5-one'), 'p1,p2,p3', 'and no change of page order');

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
             jsonb_build_object('work_id', '00000000-0000-0000-0000-00000000e082'::uuid, 'from', 2, 'to', 1,
                                'swapped_with', '00000000-0000-0000-0000-00000000e081'::uuid)) $$,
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
select throws_ok($$ select private.confirm_manga_import_apply(tests.m5_section('m5-one'), 7, true) $$, '42501', null,
  'a reader cannot call the internal confirmation helper');
select throws_ok($$ select private.publish_manga_section(tests.m5_section('m5-one'), 7) $$, '42501', null,
  'a reader cannot call the internal publish helper');
select tests.as_anon();
select throws_ok($$ select private.move_section_audited(tests.m5_section('m5-one'), -1) $$, '42501', null,
  'anon cannot call the internal move helper');
select throws_ok($$ select private.publish_manga_section(tests.m5_section('m5-one'), 7) $$, '42501', null,
  'anon cannot call the internal publish helper');
select throws_ok($$ select private.assert_media_empty() $$, '42501', null,
  'anon cannot call the migration guard');

-- Fabrication: nobody, not even the aal2 admin, can write an audit entry without the event.
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select throws_ok($$ select private.audit('section.moved', 'work_sections', tests.m5_section('m5-one'),
  '{"from":1,"to":2}'::jsonb) $$, '42501', null, 'the admin cannot call the audit helper');
select throws_ok($$ insert into public.audit_log (action, entity, entity_id)
  values ('manga.import_confirmed', 'work_sections', gen_random_uuid()) $$, '42501', null,
  'the admin cannot insert audit entries');
select is(tests.m5_audits('section.moved'), 1::bigint, 'still exactly one chapter move entry');
select is_empty(
  $$ select id from public.audit_log
     where (action like '%moved' or action like 'manga.%' or action like 'media.%')
       and meta ?| array['title', 'text', 'doc', 'filename', 'slug', 'manga_doc', 'pages', 'private_path'] $$,
  'move, manga and media entries never carry titles, text, pages, file names or paths');

-- ── 13. References and deletion of media ────────────────────────────────────────────────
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
  '23503', null, 'media used by drafts or revisions cannot be deleted');
select throws_ok($$ delete from public.media where id = '00000000-0000-0000-0000-00000000f088' $$,
  '23503', null, 'media used by a published edition cannot be deleted');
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
  array[10::bigint], 'every other work''s media and the shared images remain');
select tests.as_anon();
select is_empty($$ select name from storage.objects where name like '%0000000000a4%' or name like '%0000000000a5%' $$,
  'a stored object left behind by a deleted work is never readable');

-- ── 14. Storage writes: names, buckets, copies and moves ────────────────────────────────
select tests.as_owner();
select ok((select 'text/html' = any (allowed_mime_types) and 'image/svg+xml' = any (allowed_mime_types)
           from storage.buckets where id = 'media-private'),
  'the private bucket accepts HTML and SVG originals');
select ok((select not ('text/html' = any (allowed_mime_types)) and not ('image/svg+xml' = any (allowed_mime_types))
           from storage.buckets where id = 'media-public'),
  'the unused public bucket still never accepts HTML or SVG');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select lives_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-private', 'originals/00000000-0000-0000-0000-0000000000e1.html') $$,
  'an HTML original goes to originals/');
select lives_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-private', 'derived/00000000-0000-0000-0000-0000000000e2.json') $$,
  'a page tree goes to derived/');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-private', 'derived/00000000-0000-0000-0000-0000000000e3.html') $$, '42501', null,
  'HTML is accepted only as an original');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-private', 'derived/00000000-0000-0000-0000-0000000000e3.svg') $$, '42501', null,
  'SVG is never a derived file');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-private', 'originals/placeholder.png') $$, '42501', null,
  'originals are named by media id');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('media-public', 'derived/00000000-0000-0000-0000-0000000000e4.webp') $$, '42501', null,
  'AM1: nothing can be uploaded to the public bucket');
select throws_ok($$ update storage.objects set bucket_id = 'media-public'
                    where name = 'originals/00000000-0000-0000-0000-0000000000e1.html' $$, '42501', null,
  'AM1: no object can be moved to the public bucket');
select throws_ok($$ update storage.objects set name = 'images/x.webp'
                    where name = 'originals/00000000-0000-0000-0000-0000000000e1.html' $$, '42501', null,
  'a move must keep a valid name');
-- F11: a stored object whose type is not the row's type (e.g. an HTML file moved or copied over
-- a derived name) is never served, even when its media row is servable.
select tests.as_owner();
update storage.objects set metadata = '{"mimetype":"text/html"}'
where bucket_id = 'media-private' and name = 'derived/00000000-0000-0000-0000-00000000f088.webp';
select tests.as_anon();
select is_empty($$ select name from storage.objects where name like 'derived/%f088%' $$,
  'F11: a published derived name whose stored object is HTML is never readable');
select results_eq($$ select count(*) from public.media where id = '00000000-0000-0000-0000-00000000f088' $$,
  array[1::bigint], 'even though its media row is servable');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa080', 'aal2');
select results_eq($$ select bucket from public.media_storage_usage() order by bucket $$,
  array['avatars', 'media-private', 'media-public', 'support'], 'the admin sees storage use per bucket');
select tests.authenticate_as('11111111-1111-1111-1111-111111111080', 'aal2');
select throws_ok($$ select * from public.media_storage_usage() $$, '42501', null,
  'a reader cannot see storage use');
select tests.as_anon();
select throws_ok($$ select * from public.media_storage_usage() $$, '42501', null,
  'anon cannot see storage use');

-- ── 15. Recovery stays with the database owner ──────────────────────────────────────────
select tests.as_owner();
select lives_ok($$ update public.media set alt_text_ne = 'नमुना (placeholder)', filename = 'placeholder.png'
                   where id = '00000000-0000-0000-0000-00000000f083' $$,
  'the database owner keeps full rights for recovery');

select * from finish();
rollback;
