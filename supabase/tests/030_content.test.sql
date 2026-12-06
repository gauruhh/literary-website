-- Works, drafts, sections, collections, media and publishing. (Manga pages: 080_media_manga.)
-- ST-01 · ST-02 · ST-03 · ST-04, plus draft/published separation and verse preservation.
begin;
select no_plan();

select tests.create_user('11111111-1111-1111-1111-111111111111', 'reader1@example.test');
select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin@example.test');
select tests.make_admin('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

select tests.create_work('00000000-0000-0000-0000-00000000a001', 'placeholder-published');
select tests.create_work('00000000-0000-0000-0000-00000000a002', 'placeholder-draft', 'draft');
select tests.create_work('00000000-0000-0000-0000-00000000a003', 'placeholder-scheduled', 'scheduled');
select tests.create_work('00000000-0000-0000-0000-00000000a004', 'placeholder-deleted', 'published', now(), true);
select tests.create_work('00000000-0000-0000-0000-00000000a005', 'placeholder-future', 'published', now() + interval '1 day');

insert into public.work_sections (id, work_id, position, slug, status, title, published_doc, published_at)
values
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a001', 1, 'one', 'published', 'Placeholder Chapter 1', tests.doc(), now()),
  ('00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-00000000a001', 2, 'two', 'draft', null, null, null),
  ('00000000-0000-0000-0000-00000000b003', '00000000-0000-0000-0000-00000000a002', 1, 'one', 'published', 'Placeholder Chapter 1', tests.doc(), now());
insert into public.work_section_drafts (section_id, title, doc)
values ('00000000-0000-0000-0000-00000000b002', 'Placeholder Chapter 2 draft', tests.doc('Placeholder draft.'));

-- Covers: originals are never servable; their processed copies (variants) are servable only
-- while a public work uses them (migration 10). a001 is published, a002 is a draft.
insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
values
  ('00000000-0000-0000-0000-00000000c001', 'image', 'original', '00000000-0000-0000-0000-00000000a001', null,
   'originals/00000000-0000-0000-0000-00000000c001.png', 'image/png', 10, repeat('a', 64)),
  ('00000000-0000-0000-0000-00000000c002', 'image', 'original', '00000000-0000-0000-0000-00000000a002', null,
   'originals/00000000-0000-0000-0000-00000000c002.png', 'image/png', 10, repeat('b', 64));
insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
values
  ('00000000-0000-0000-0000-00000000c003', 'image', 'variant', '00000000-0000-0000-0000-00000000a001',
   '00000000-0000-0000-0000-00000000c001', 'derived/00000000-0000-0000-0000-00000000c003.webp',
   'image/webp', 10, repeat('c', 64)),
  ('00000000-0000-0000-0000-00000000c004', 'image', 'variant', '00000000-0000-0000-0000-00000000a002',
   '00000000-0000-0000-0000-00000000c002', 'derived/00000000-0000-0000-0000-00000000c004.webp',
   'image/webp', 10, repeat('d', 64));
update public.works set cover_media_id = '00000000-0000-0000-0000-00000000c001'
where id = '00000000-0000-0000-0000-00000000a001';
update public.works set cover_media_id = '00000000-0000-0000-0000-00000000c002'
where id = '00000000-0000-0000-0000-00000000a002';

insert into public.collections (id, slug, lang, title, status, published_at)
values
  ('00000000-0000-0000-0000-00000000d001', 'placeholder-collection', 'en', 'Placeholder Collection', 'published', now()),
  ('00000000-0000-0000-0000-00000000d002', 'placeholder-hidden', 'en', 'Placeholder Hidden', 'draft', null);
insert into public.collection_items (collection_id, work_id, position)
values
  ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000a001', 1),
  ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000a002', 2),
  ('00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000a001', 1);

-- ── Anonymous visitor ───────────────────────────────────────────────────────────────────
select tests.as_anon();
select results_eq($$ select slug from public.works order by slug $$,
  array['placeholder-published'],
  'ST-01: anon sees only published, current, non-deleted works');
select is_empty($$ select id from public.works where status <> 'published' $$,
  'ST-01: anon sees no draft or scheduled works');
select throws_ok($$ select doc from public.work_drafts $$, '42501', null,
  'ST-02: anon cannot read drafts at all');
select throws_ok($$ select doc from public.work_section_drafts $$, '42501', null,
  'ST-02: anon cannot read section drafts');
select results_eq($$ select slug from public.work_sections order by slug $$, array['one'],
  'anon sees only published sections of published works');
select results_eq($$ select id from public.media $$,
  array['00000000-0000-0000-0000-00000000c003'::uuid],
  'anon sees only processed copies used by public works (not originals, not a draft work''s copy)');
select results_eq($$ select slug from public.collections $$, array['placeholder-collection'],
  'anon sees only published collections');
select results_eq($$ select work_id from public.collection_items $$,
  array['00000000-0000-0000-0000-00000000a001'::uuid],
  'anon sees collection entries only when both collection and work are public');
select throws_ok($$ insert into public.works (kind, slug, lang) values ('poem', 'x', 'en') $$,
  '42501', null, 'anon cannot create works');
select throws_ok($$ select public.publish_work('00000000-0000-0000-0000-00000000a002', 1) $$,
  '42501', null, 'anon cannot call publish_work');

-- ── Reader ──────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('11111111-1111-1111-1111-111111111111', 'aal2');
select results_eq($$ select count(*) from public.works $$, array[1::bigint],
  'a reader sees the same works as anon');
select is_empty($$ select doc from public.work_drafts $$,
  'ST-02: a reader cannot read any draft, including drafts of published works');
select is_empty($$ select doc from public.work_section_drafts $$,
  'ST-02: a reader cannot read section drafts');
select is_empty($$ select id from public.work_revisions $$, 'a reader cannot read revisions');
select throws_ok($$ insert into public.works (kind, slug, lang) values ('poem', 'reader-work', 'en') $$,
  '42501', null, 'ST-03: a reader cannot insert works');
select throws_ok(
  $$ update public.works set title = 'Hijacked' where id = '00000000-0000-0000-0000-00000000a001' $$,
  '42501', null, 'ST-03: a reader cannot update works');
select is_empty(
  $$ delete from public.works where id = '00000000-0000-0000-0000-00000000a001' returning id $$,
  'ST-03: a reader cannot delete works');
select throws_ok(
  $$ insert into public.work_drafts (work_id, title) values ('00000000-0000-0000-0000-00000000a002', 'x') $$,
  '42501', null, 'ST-03: a reader cannot write drafts');
select throws_ok($$ insert into public.media (id, kind, private_path, mime, bytes, sha256)
  values ('00000000-0000-0000-0000-00000000c0ff', 'image',
          'originals/00000000-0000-0000-0000-00000000c0ff.png', 'image/png', 1, repeat('c', 64)) $$,
  '42501', null, 'a reader cannot register media');
select throws_ok($$ select public.publish_work('00000000-0000-0000-0000-00000000a002', 1) $$,
  '42501', null, 'a reader cannot publish');

-- ── Administrator without MFA (aal1) ────────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal1');
select throws_ok(
  $$ update public.works set featured_rank = 1 where id = '00000000-0000-0000-0000-00000000a001' $$,
  '42501', null, 'ST-04: an aal1 admin cannot update works');
select throws_ok($$ insert into public.works (kind, slug, lang) values ('poem', 'aal1-work', 'en') $$,
  '42501', null, 'ST-04: an aal1 admin cannot insert works');
select is_empty($$ select doc from public.work_drafts $$, 'ST-04: an aal1 admin cannot read drafts');
select throws_ok($$ select public.publish_work('00000000-0000-0000-0000-00000000a002', 1) $$,
  '42501', null, 'ST-04: an aal1 admin cannot publish');

-- Denied writes left the rows intact
select tests.as_owner();
select results_eq(
  $$ select title, featured_rank from public.works where id = '00000000-0000-0000-0000-00000000a001' $$,
  $$ values ('Placeholder placeholder-published'::text, null::smallint) $$,
  'denied updates left the published work unchanged');

-- ── Administrator with MFA (aal2) ───────────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal2');
select results_eq($$ select count(*) from public.works $$, array[5::bigint],
  'the aal2 admin sees every work, including drafts and deleted ones');
select results_eq($$ select count(*) from public.work_drafts $$, array[5::bigint],
  'the aal2 admin reads drafts');

-- M6 (OI-33): works are created only through create_work; the fixed-id fixture is the owner's.
select throws_ok($$
  insert into public.works (id, kind, slug, lang)
  values ('00000000-0000-0000-0000-00000000a010', 'poem', 'placeholder-verse', 'ne')
$$, '42501', null, 'even the aal2 admin cannot insert works directly');
select tests.as_owner();
insert into public.works (id, kind, slug, lang)
values ('00000000-0000-0000-0000-00000000a010', 'poem', 'placeholder-verse', 'ne');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal2');
select lives_ok($$
  insert into public.work_drafts (work_id, title, doc)
  values ('00000000-0000-0000-0000-00000000a010', 'नमुना कविता',
    tests.doc(E'नमुना पङ्क्ति एक\n    नमुना पङ्क्ति दुई  \n\n\tनमुना पङ्क्ति तीन'))
$$, 'the aal2 admin writes its draft');

select results_eq(
  $$ select status::text, title from public.publish_work('00000000-0000-0000-0000-00000000a010', 1) $$,
  $$ values ('published'::text, 'नमुना कविता'::text) $$,
  'publish_work copies the draft into the published snapshot');
select ok(
  (select published_doc = tests.doc(E'नमुना पङ्क्ति एक\n    नमुना पङ्क्ति दुई  \n\n\tनमुना पङ्क्ति तीन')
   from public.works where id = '00000000-0000-0000-0000-00000000a010'),
  'publishing preserves verse whitespace, tabs and blank lines exactly (rule 2)');
select ok(
  (select search_tsv is not null and search_tsv <> ''::tsvector
   from public.works where id = '00000000-0000-0000-0000-00000000a010'),
  'publishing builds the search vector (Nepali configuration)');
select results_eq(
  $$ select count(*) from public.work_revisions
     where work_id = '00000000-0000-0000-0000-00000000a010' and reason = 'publish' $$,
  array[1::bigint], 'publishing records a revision');

-- Editing the draft after publication must not change what readers see.
select lives_ok($$
  update public.work_drafts set title = 'नमुना कविता (परिमार्जित)', version = version + 1
  where work_id = '00000000-0000-0000-0000-00000000a010'
$$, 'the admin edits the draft of a published work');
select tests.as_anon();
select results_eq(
  $$ select title from public.works where id = '00000000-0000-0000-0000-00000000a010' $$,
  array['नमुना कविता'], 'draft edits stay invisible until republished');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal2');
select results_eq(
  $$ select title, published_version from public.publish_work('00000000-0000-0000-0000-00000000a010', 2) $$,
  $$ values ('नमुना कविता (परिमार्जित)'::text, 2) $$,
  'republishing shows the new draft and version');

select results_eq(
  $$ select status::text from public.publish_section('00000000-0000-0000-0000-00000000b002', 1) $$,
  array['published'], 'publish_section publishes a chapter draft');

select results_eq(
  $$ select status::text from public.unpublish_work('00000000-0000-0000-0000-00000000a010') $$,
  array['draft'], 'unpublish_work hides a work');
select tests.as_anon();
select is_empty($$ select id from public.works where id = '00000000-0000-0000-0000-00000000a010' $$,
  'an unpublished work disappears for anon');

-- Integrity checks (constraints hold for every role, including the owner)
select tests.as_owner();
select throws_ok(
  $$ update public.works set status = 'published' where id = '00000000-0000-0000-0000-00000000a002' $$,
  '23514', null, 'a work cannot be marked published without a snapshot (use publish_work)');
select throws_ok($$ insert into public.works (kind, slug, lang) values ('poem', 'Not A Slug', 'en') $$,
  '23514', null, 'slugs are lowercase-hyphenated');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal2');
select throws_ok(
  $$ update public.work_drafts set title = 'e' || U&'\0301'
     where work_id = '00000000-0000-0000-0000-00000000a002' $$,
  '23514', null, 'titles must be NFC');
select throws_ok(
  $$ update public.work_drafts set doc = '{"type":"paragraph"}'
     where work_id = '00000000-0000-0000-0000-00000000a002' $$,
  '23514', null, 'drafts must be ProseMirror documents');
select throws_ok($$ select public.publish_work('00000000-0000-0000-0000-00000000ffff', 1) $$,
  'P0002', null, 'publishing an unknown work fails cleanly');

select * from finish();
rollback;
