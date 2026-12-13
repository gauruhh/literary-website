-- Migration 16 · FR-07 figures: publication checks, the recorded image references, and which
-- derived files visitors and readers can be served (public, protected with and without a
-- grant, draft, unpublished, Trash, chapters), originals never. Fabricated users, placeholder
-- text and placeholder files only.
begin;
select no_plan();

-- ── Fixtures (as the owner) ─────────────────────────────────────────────────────────────
select tests.create_user('f7000000-0000-0000-0000-0000000000a1', 'f7-reader@example.test', 'Placeholder F7 Reader');
select tests.create_user('f7000000-0000-0000-0000-0000000000aa', 'f7-admin@example.test');
select tests.make_admin('f7000000-0000-0000-0000-0000000000aa');

select tests.create_work('f7000000-0000-0000-0000-0000000000b1', 'placeholder-f7-public');
select tests.create_work('f7000000-0000-0000-0000-0000000000b2', 'placeholder-f7-protected');
select tests.create_work('f7000000-0000-0000-0000-0000000000b3', 'placeholder-f7-other');
update public.works set kind = 'story' where id = 'f7000000-0000-0000-0000-0000000000b1';

-- Image originals: d1 of b1, d2 of b2, d3 of b3 (another work), d4 shared (no work);
-- a PDF original d5 of b1. Each image has one derived copy (e1..e4).
insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
values
  ('f7000000-0000-0000-0000-0000000000d1', 'image', 'original', 'f7000000-0000-0000-0000-0000000000b1', null, 'originals/f7000000-0000-0000-0000-0000000000d1.png', 'image/png', 10, repeat('1', 64)),
  ('f7000000-0000-0000-0000-0000000000d2', 'image', 'original', 'f7000000-0000-0000-0000-0000000000b2', null, 'originals/f7000000-0000-0000-0000-0000000000d2.png', 'image/png', 10, repeat('2', 64)),
  ('f7000000-0000-0000-0000-0000000000d3', 'image', 'original', 'f7000000-0000-0000-0000-0000000000b3', null, 'originals/f7000000-0000-0000-0000-0000000000d3.png', 'image/png', 10, repeat('3', 64)),
  ('f7000000-0000-0000-0000-0000000000d4', 'image', 'original', null, null, 'originals/f7000000-0000-0000-0000-0000000000d4.png', 'image/png', 10, repeat('4', 64)),
  ('f7000000-0000-0000-0000-0000000000d5', 'pdf', 'original', 'f7000000-0000-0000-0000-0000000000b1', null, 'originals/f7000000-0000-0000-0000-0000000000d5.pdf', 'application/pdf', 10, repeat('5', 64));
insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, width, height, sha256)
values
  ('f7000000-0000-0000-0000-0000000000e1', 'image', 'variant', 'f7000000-0000-0000-0000-0000000000b1', 'f7000000-0000-0000-0000-0000000000d1', 'derived/f7000000-0000-0000-0000-0000000000e1.webp', 'image/webp', 10, 480, 320, repeat('6', 64)),
  ('f7000000-0000-0000-0000-0000000000e2', 'image', 'variant', 'f7000000-0000-0000-0000-0000000000b2', 'f7000000-0000-0000-0000-0000000000d2', 'derived/f7000000-0000-0000-0000-0000000000e2.webp', 'image/webp', 10, 480, 320, repeat('7', 64)),
  ('f7000000-0000-0000-0000-0000000000e3', 'image', 'variant', 'f7000000-0000-0000-0000-0000000000b3', 'f7000000-0000-0000-0000-0000000000d3', 'derived/f7000000-0000-0000-0000-0000000000e3.webp', 'image/webp', 10, 480, 320, repeat('8', 64)),
  ('f7000000-0000-0000-0000-0000000000e4', 'image', 'variant', null, 'f7000000-0000-0000-0000-0000000000d4', 'derived/f7000000-0000-0000-0000-0000000000e4.webp', 'image/webp', 10, 480, 320, repeat('9', 64));

-- A document with one figure, as the editor stores it (placeholder caption).
create function tests.fig_doc(p_media text, p_alt text, p_decorative boolean default false)
returns jsonb language sql immutable as $$
  select jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
      jsonb_build_object('type', 'text', 'text', 'Placeholder text before the image.'))),
    jsonb_build_object('type', 'figure',
      'attrs', jsonb_build_object('mediaId', p_media, 'alt', p_alt, 'decorative', p_decorative),
      'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Placeholder caption.')))));
$$;
create function tests.f7_set_draft(p_work uuid, p_doc jsonb) returns void
language sql security definer as $$
  update public.work_drafts set doc = p_doc, version = version + 1 where work_id = p_work;
$$;
create function tests.f7_version(p_work uuid) returns integer
language sql security definer as $$ select version from public.work_drafts where work_id = p_work; $$;
create function tests.f7_served(p_media uuid) returns integer
language sql as $$ select count(*)::integer from public.media where id = p_media; $$;

-- ── Structure and privileges ────────────────────────────────────────────────────────────
select is((select count(*)::integer from public.works where cardinality(published_media_ids) > 0), 0,
  'existing works start with no figure references');
select is((select count(*)::integer from public.work_sections where cardinality(published_media_ids) > 0), 0,
  'existing chapters start with no figure references');
select ok(not has_column_privilege('authenticated', 'public.works', 'published_media_ids', 'update')
          and not has_column_privilege('authenticated', 'public.works', 'published_media_ids', 'insert')
          and not has_column_privilege('authenticated', 'public.work_sections', 'published_media_ids', 'update')
          and not has_column_privilege('anon', 'public.works', 'published_media_ids', 'update'),
  'figure references cannot be written through the Data API');
select ok(not has_function_privilege('anon', 'private.figure_media_ids(jsonb, uuid)', 'execute'),
  'visitors cannot call the figure check');

-- ── Before publication: nothing is served ───────────────────────────────────────────────
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b1',
  tests.fig_doc('f7000000-0000-0000-0000-0000000000d1', 'Placeholder description of the image.'));
select tests.as_anon();
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e1'), 0, 'a figure only in a draft is not served');

-- ── Publication checks (aal2 administrator) ─────────────────────────────────────────────
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal1');
select throws_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b1',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b1')) $$,
  '42501', null, 'aal1 cannot publish');
select tests.as_owner();
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b1',
  tests.fig_doc('f7000000-0000-0000-0000-0000000000d1', '   '));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b1',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b1')) $$,
  '22023', 'Image 1 needs alternative text, or must be marked decorative.', 'F1: an informative image needs alt text');
select tests.as_owner();
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b1',
  tests.fig_doc('f7000000-0000-0000-0000-0000000000d1', 'Placeholder alt', true));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b1',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b1')) $$,
  '22023', 'Image 1 is marked decorative, so its alternative text must be empty.', 'F1: a decorative image has empty alt text');
select tests.as_owner();
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b1',
  tests.fig_doc('f7000000-0000-0000-0000-0000000000d3', 'Placeholder alt'));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b1',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b1')) $$,
  '22023', 'Image 1 is not an image of this work.', 'another work''s image is refused');
select tests.as_owner();
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b1',
  tests.fig_doc('f7000000-0000-0000-0000-0000000000d5', 'Placeholder alt'));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b1',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b1')) $$,
  '22023', 'Image 1 is not an image of this work.', 'a PDF is not an image');
select tests.as_owner();
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b1',
  tests.fig_doc('f7000000-0000-0000-0000-0000000000e1', 'Placeholder alt'));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b1',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b1')) $$,
  '22023', 'Image 1 is not an image of this work.', 'a derived copy is not accepted, only an original');
select tests.as_owner();
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b1',
  tests.fig_doc('not-a-uuid', 'Placeholder alt'));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b1',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b1')) $$,
  '22023', 'Image 1 has no image chosen.', 'a malformed reference is refused');
select tests.as_owner();
select is((select published_doc from public.works where id = 'f7000000-0000-0000-0000-0000000000b1'), tests.doc(),
  'refused publications changed nothing');

-- Decorative with empty alt text, and a shared image: accepted.
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b1',
  tests.fig_doc('f7000000-0000-0000-0000-0000000000d4', '', true));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b1',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b1')) $$,
  'a decorative shared image is accepted');
select tests.as_owner();
select is((select published_media_ids from public.works where id = 'f7000000-0000-0000-0000-0000000000b1'),
  array['f7000000-0000-0000-0000-0000000000d4']::uuid[], 'the shared image is recorded');

-- The work's own image, informative.
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b1',
  tests.fig_doc('f7000000-0000-0000-0000-0000000000d1', 'Placeholder description of the image.'));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b1',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b1')) $$,
  'an informative image of the work is accepted');
select tests.as_owner();
select is((select published_media_ids from public.works where id = 'f7000000-0000-0000-0000-0000000000b1'),
  array['f7000000-0000-0000-0000-0000000000d1']::uuid[], 'republishing replaces the recorded images');
-- (every revision in this transaction has the same created_at, so match on content)
select ok(exists (select 1 from public.work_revisions where work_id = 'f7000000-0000-0000-0000-0000000000b1'
                  and reason = 'publish'
                  and doc #>> '{content,1,attrs,mediaId}' = 'f7000000-0000-0000-0000-0000000000d1'
                  and doc #>> '{content,1,attrs,alt}' = 'Placeholder description of the image.'),
  'the publish revision keeps the figure and its alt text');

-- ── Serving: public work ────────────────────────────────────────────────────────────────
select tests.as_anon();
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e1'), 1, 'a published figure''s copy is served to visitors');
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000d1'), 0, 'the original is never served');
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e4'), 0, 'an image no longer published is not served');
select results_eq($$ select original_id, id, width from public.work_figure_media('f7000000-0000-0000-0000-0000000000b1') $$,
  $$ values ('f7000000-0000-0000-0000-0000000000d1'::uuid, 'f7000000-0000-0000-0000-0000000000e1'::uuid, 480) $$,
  'the reading page learns the figure''s served copy');

-- Draft edits do not change what is served until republished.
select tests.as_owner();
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b1', tests.doc('Placeholder without images.'));
select tests.as_anon();
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e1'), 1, 'removing the figure in the draft only changes nothing yet');

-- Chapters: a figure in a published chapter of a published work.
select tests.as_owner();
insert into public.work_sections (id, work_id, position, slug, status)
values ('f7000000-0000-0000-0000-0000000000c1', 'f7000000-0000-0000-0000-0000000000b1', 1, 'one', 'draft');
insert into public.work_section_drafts (section_id, title, doc)
values ('f7000000-0000-0000-0000-0000000000c1', 'Placeholder chapter',
        tests.fig_doc('f7000000-0000-0000-0000-0000000000d4', 'Placeholder alt'));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.publish_section('f7000000-0000-0000-0000-0000000000c1',
                    (select version from public.work_section_drafts where section_id = 'f7000000-0000-0000-0000-0000000000c1')) $$,
  'a chapter with a figure is published');
select tests.as_owner();
select is((select published_media_ids from public.work_sections where id = 'f7000000-0000-0000-0000-0000000000c1'),
  array['f7000000-0000-0000-0000-0000000000d4']::uuid[], 'the chapter records its image');
select tests.as_anon();
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e4'), 1, 'a published chapter''s figure is served');
select results_eq($$ select id from public.work_figure_media('f7000000-0000-0000-0000-0000000000b1', 'f7000000-0000-0000-0000-0000000000c1') $$,
  $$ values ('f7000000-0000-0000-0000-0000000000e4'::uuid) $$, 'the chapter''s figures, by chapter');
select is_empty($$ select id from public.work_figure_media('f7000000-0000-0000-0000-0000000000b3', 'f7000000-0000-0000-0000-0000000000c1') $$,
  'a chapter asked for under another work returns nothing');

-- Unpublishing the work withdraws both at once.
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.unpublish_work('f7000000-0000-0000-0000-0000000000b1') $$, 'unpublished');
select tests.as_anon();
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e1'), 0, 'after unpublishing, the work''s figure is not served');
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e4'), 0, 'nor the chapter''s');
select is_empty($$ select id from public.work_figure_media('f7000000-0000-0000-0000-0000000000b1') $$,
  'the reader function returns nothing for an unpublished work');

-- ── Serving: protected work ─────────────────────────────────────────────────────────────
select tests.as_owner();
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b2',
  tests.fig_doc('f7000000-0000-0000-0000-0000000000d2', 'Placeholder alt'));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b2',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b2')) $$, 'protected-to-be work published');
select lives_ok($$ select public.set_work_access_level('f7000000-0000-0000-0000-0000000000b2', 'protected',
                    'Placeholder-Fig-Key-01', true) $$, 'work made protected');
select tests.as_anon();
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e2'), 0, 'a protected work''s figure is not served to visitors');
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000a1');
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e2'), 0, 'nor to a reader without a grant');
select is_empty($$ select id from public.work_figure_media('f7000000-0000-0000-0000-0000000000b2') $$,
  'the reader function returns nothing without a grant');
select is(public.redeem_work_key('f7000000-0000-0000-0000-0000000000b2', 'Placeholder-Fig-Key-01'), 'granted', 'the reader redeems the key');
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e2'), 1, 'with a grant the figure is served');
select results_eq($$ select id from public.work_figure_media('f7000000-0000-0000-0000-0000000000b2') $$,
  $$ values ('f7000000-0000-0000-0000-0000000000e2'::uuid) $$, 'and the reader function lists it');
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000d2'), 0, 'never the original, even with a grant');
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.change_work_access_key('f7000000-0000-0000-0000-0000000000b2', 'Placeholder-Fig-Key-02') $$,
  'the key is changed (grants end)');
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000a1');
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e2'), 0, 'after a key change the figure is no longer served');

-- ── Trash ───────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.set_work_access_level('f7000000-0000-0000-0000-0000000000b2', 'public') $$,
  'the work is made public again');
select tests.as_anon();
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e2'), 1, 'public again: served');
select tests.as_owner();
update public.works set deleted_at = now(), status = 'draft' where id = 'f7000000-0000-0000-0000-0000000000b2';
select tests.as_anon();
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000e2'), 0, 'a work in Trash serves no figure');

-- ── Image-only works and chapters (owner, 2026-12-14) ──────────────────────────────────
-- A valid image alone is a complete work: no caption or prose is needed. An empty or invalid
-- image reference is never content. A document with no text and no image is still refused.
select tests.as_owner();
select tests.create_work('f7000000-0000-0000-0000-0000000000b4', 'placeholder-f7-image-only');
insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
values ('f7000000-0000-0000-0000-0000000000d6', 'image', 'original', 'f7000000-0000-0000-0000-0000000000b4', null,
        'originals/f7000000-0000-0000-0000-0000000000d6.png', 'image/png', 10, repeat('a', 64));
create function tests.image_only(p_media text, p_alt text, p_decorative boolean default false)
returns jsonb language sql immutable as $$
  select jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'figure',
      'attrs', jsonb_build_object('mediaId', p_media, 'alt', p_alt, 'decorative', p_decorative))));
$$;

select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b4', tests.image_only(null, 'Placeholder alt'));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b4',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b4')) $$,
  '22023', 'Image 1 has no image chosen.', 'image-only: an empty image reference is not content');
select tests.as_owner();
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b4',
  tests.image_only('f7000000-0000-0000-0000-0000000000d3', 'Placeholder alt'));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b4',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b4')) $$,
  '22023', 'Image 1 is not an image of this work.', 'image-only: another work''s image is refused');
select tests.as_owner();
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b4',
  tests.image_only('f7000000-0000-0000-0000-0000000000d6', ''));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b4',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b4')) $$,
  '22023', 'Image 1 needs alternative text, or must be marked decorative.',
  'image-only: an informative image still needs alt text');
select tests.as_owner();
select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b4', '{"type": "doc", "content": []}'::jsonb);
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b4',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b4')) $$,
  '22023', 'There is no text to publish.', 'a document with no text and no image is still refused');
select tests.as_owner();
select ok((select published_doc = tests.doc() and cardinality(published_media_ids) = 0
            from public.works where id = 'f7000000-0000-0000-0000-0000000000b4'),
  'refused image-only publications changed nothing');

select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b4',
  tests.image_only('f7000000-0000-0000-0000-0000000000d6', 'Placeholder description of the image.'));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b4',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b4')) $$,
  'an uncaptioned informative image alone is a publishable work');
select tests.as_owner();
select is((select published_media_ids from public.works where id = 'f7000000-0000-0000-0000-0000000000b4'),
  array['f7000000-0000-0000-0000-0000000000d6']::uuid[], 'the image-only work records its image');

select tests.f7_set_draft('f7000000-0000-0000-0000-0000000000b4',
  tests.image_only('f7000000-0000-0000-0000-0000000000d6', '', true));
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.publish_work('f7000000-0000-0000-0000-0000000000b4',
                    tests.f7_version('f7000000-0000-0000-0000-0000000000b4')) $$,
  'an image marked decorative alone is a publishable work');

-- Chapters: the same rules.
select tests.as_owner();
insert into public.work_sections (id, work_id, position, slug, status)
values ('f7000000-0000-0000-0000-0000000000c4', 'f7000000-0000-0000-0000-0000000000b4', 1, 'image-only', 'draft');
insert into public.work_section_drafts (section_id, title, doc)
values ('f7000000-0000-0000-0000-0000000000c4', 'Placeholder chapter', '{"type": "doc", "content": []}'::jsonb);
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.publish_section('f7000000-0000-0000-0000-0000000000c4',
                    (select version from public.work_section_drafts where section_id = 'f7000000-0000-0000-0000-0000000000c4')) $$,
  '22023', 'There is no text to publish.', 'an empty chapter is still refused');
select tests.as_owner();
update public.work_section_drafts set doc = tests.image_only('not-a-uuid', 'Placeholder alt'), version = version + 1
where section_id = 'f7000000-0000-0000-0000-0000000000c4';
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.publish_section('f7000000-0000-0000-0000-0000000000c4',
                    (select version from public.work_section_drafts where section_id = 'f7000000-0000-0000-0000-0000000000c4')) $$,
  '22023', 'Image 1 has no image chosen.', 'an image-only chapter with an invalid reference is refused');
select tests.as_owner();
update public.work_section_drafts set doc = tests.image_only('f7000000-0000-0000-0000-0000000000d6', 'Placeholder alt'),
  version = version + 1
where section_id = 'f7000000-0000-0000-0000-0000000000c4';
select tests.authenticate_as('f7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.publish_section('f7000000-0000-0000-0000-0000000000c4',
                    (select version from public.work_section_drafts where section_id = 'f7000000-0000-0000-0000-0000000000c4')) $$,
  'an image-only chapter is publishable');
select tests.as_anon();
select is(tests.f7_served('f7000000-0000-0000-0000-0000000000d6'), 0, 'an image-only work never serves its original');

select * from finish();
rollback;
