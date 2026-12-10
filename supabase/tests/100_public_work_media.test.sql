-- Phase 4 R4 · migration 12: public.work_served_media. Positive and negative cases.
-- Fabricated placeholder data only.
begin;
select no_plan();

-- ── Fixtures (as the owner) ─────────────────────────────────────────────────────────────
insert into public.works (id, kind, status, slug, lang, title, published_doc, published_version, published_at)
values
  ('00000000-0000-0000-0000-00000000e101', 'pdf', 'published', 'placeholder-r4-public', 'en',
   'Placeholder public work', tests.doc(), 1, now()),
  ('00000000-0000-0000-0000-00000000e102', 'pdf', 'published', 'placeholder-r4-future', 'en',
   'Placeholder scheduled work', tests.doc(), 1, now() + interval '1 day');
insert into public.works (id, kind, slug, lang)
values ('00000000-0000-0000-0000-00000000e103', 'pdf', 'placeholder-r4-draft', 'en');

-- For each work: an image original with two WebP copies, and a PDF original with its copy.
insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
select o.id, o.kind, 'original', o.work_id, null, 'originals/' || o.id || o.ext, o.mime, 10, repeat(o.c, 64)
from (values
  ('00000000-0000-0000-0000-00000000c101'::uuid, 'image'::public.media_kind, '00000000-0000-0000-0000-00000000e101'::uuid, '.png', 'image/png', '1'),
  ('00000000-0000-0000-0000-00000000d101'::uuid, 'pdf'::public.media_kind, '00000000-0000-0000-0000-00000000e101'::uuid, '.pdf', 'application/pdf', '2'),
  ('00000000-0000-0000-0000-00000000c102'::uuid, 'image'::public.media_kind, '00000000-0000-0000-0000-00000000e102'::uuid, '.png', 'image/png', '3'),
  ('00000000-0000-0000-0000-00000000c103'::uuid, 'image'::public.media_kind, '00000000-0000-0000-0000-00000000e103'::uuid, '.png', 'image/png', '4')
) as o(id, kind, work_id, ext, mime, c);
insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, width, height, pages, sha256, alt_text_en)
values
  ('00000000-0000-0000-0000-0000000c1011', 'image', 'variant', '00000000-0000-0000-0000-00000000e101',
   '00000000-0000-0000-0000-00000000c101', 'derived/00000000-0000-0000-0000-0000000c1011.webp', 'image/webp', 10, 800, 1200, null, repeat('5', 64), 'Placeholder cover'),
  ('00000000-0000-0000-0000-0000000c1012', 'image', 'variant', '00000000-0000-0000-0000-00000000e101',
   '00000000-0000-0000-0000-00000000c101', 'derived/00000000-0000-0000-0000-0000000c1012.webp', 'image/webp', 10, 400, 600, null, repeat('6', 64), 'Placeholder cover'),
  ('00000000-0000-0000-0000-0000000d1011', 'pdf', 'variant', '00000000-0000-0000-0000-00000000e101',
   '00000000-0000-0000-0000-00000000d101', 'derived/00000000-0000-0000-0000-0000000d1011.pdf', 'application/pdf', 10, null, null, 3, repeat('7', 64), null),
  ('00000000-0000-0000-0000-0000000c1021', 'image', 'variant', '00000000-0000-0000-0000-00000000e102',
   '00000000-0000-0000-0000-00000000c102', 'derived/00000000-0000-0000-0000-0000000c1021.webp', 'image/webp', 10, 400, 600, null, repeat('8', 64), null),
  ('00000000-0000-0000-0000-0000000c1031', 'image', 'variant', '00000000-0000-0000-0000-00000000e103',
   '00000000-0000-0000-0000-00000000c103', 'derived/00000000-0000-0000-0000-0000000c1031.webp', 'image/webp', 10, 400, 600, null, repeat('9', 64), null);
update public.works set cover_media_id = '00000000-0000-0000-0000-00000000c101',
                        pdf_media_id = '00000000-0000-0000-0000-00000000d101'
  where id = '00000000-0000-0000-0000-00000000e101';
update public.works set cover_media_id = '00000000-0000-0000-0000-00000000c102'
  where id = '00000000-0000-0000-0000-00000000e102';
update public.works set cover_media_id = '00000000-0000-0000-0000-00000000c103'
  where id = '00000000-0000-0000-0000-00000000e103';

-- ── Privileges ──────────────────────────────────────────────────────────────────────────
select ok(
  has_function_privilege('anon', 'public.work_served_media(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.work_served_media(uuid)', 'execute'),
  'visitors may call the lookup');
select ok(
  not (select prosecdef from pg_proc where oid = 'public.work_served_media(uuid)'::regprocedure)
  and (select prosecdef from pg_proc where oid = 'private.work_served_media(uuid)'::regprocedure),
  'invoker wrapper in public, definer helper in private');
select ok(
  not has_column_privilege('anon', 'public.media', 'original_id', 'select')
  and not has_column_privilege('authenticated', 'public.media', 'original_id', 'select'),
  'original_id stays unreadable (OI-22): no column grant was widened');

-- ── As a visitor ────────────────────────────────────────────────────────────────────────
select tests.as_anon();
select results_eq(
  $$ select slot, id::text, mime, width, pages, alt_text_en
     from public.work_served_media('00000000-0000-0000-0000-00000000e101') $$,
  $$ values ('cover', '00000000-0000-0000-0000-0000000c1012', 'image/webp', 400, null::int, 'Placeholder cover'),
            ('cover', '00000000-0000-0000-0000-0000000c1011', 'image/webp', 800, null::int, 'Placeholder cover'),
            ('pdf', '00000000-0000-0000-0000-0000000d1011', 'application/pdf', null::int, 3, null) $$,
  'a public work: its cover copies (smallest first) and its PDF copy, never the originals');
select is_empty(
  $$ select * from public.work_served_media('00000000-0000-0000-0000-00000000e102') $$,
  'a scheduled work (publication time not reached): nothing');
select is_empty(
  $$ select * from public.work_served_media('00000000-0000-0000-0000-00000000e103') $$,
  'a draft: nothing');
select is_empty(
  $$ select * from public.work_served_media('00000000-0000-0000-0000-0000000000ff') $$,
  'an unknown work: nothing');
-- The copies it names are the ones the media route will serve (same visibility rule).
select results_eq(
  $$ select count(*)::int from public.media where id in (
       select id from public.work_served_media('00000000-0000-0000-0000-00000000e101')) $$,
  $$ values (3) $$,
  'every copy returned is readable under the media policy');

-- ── Unpublishing and Trash revoke it ────────────────────────────────────────────────────
select tests.as_owner();
update public.works set deleted_at = now() where id = '00000000-0000-0000-0000-00000000e101';
select tests.as_anon();
select is_empty(
  $$ select * from public.work_served_media('00000000-0000-0000-0000-00000000e101') $$,
  'a work in Trash: nothing');
select tests.as_owner();
update public.works set deleted_at = null, status = 'draft'
  where id = '00000000-0000-0000-0000-00000000e101';
select tests.as_anon();
select is_empty(
  $$ select * from public.work_served_media('00000000-0000-0000-0000-00000000e101') $$,
  'an unpublished work: nothing');

select tests.as_owner();
select * from finish();
rollback;
