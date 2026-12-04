-- Phase 3 M5 · migration 10b · Media roles, manga chapters, parts, storage rules, move audit.
--
-- Design: docs/plans/phase-3-m5-migration-10-design.md (owner-approved 2026-12-04), amended
-- after the security review (docs/security/m5-migration-10-review.md, amendments AM1–AM9,
-- owner-approved 2026-12-04). Requires 10a (20261204120000_media_enums.sql). Applied only by
-- the owner, after separate approval.
--
-- What the database enforces here is metadata: roles, ownership, paths, references, visibility,
-- versions, permissions and audit. It never sees file contents: the server must still check
-- every upload's real type (magic bytes), size, SHA-256, pixel counts, SVG/HTML structure and PDF
-- pages, and the importer must validate page trees (design §7).
--
-- Who may change what (review §4): the aal2 *application administrator* is an ordinary
-- `authenticated` database role restricted by RLS and by the column privileges below; it has
-- no direct API path around the controlled functions for the protected columns. The *database
-- owner* (`postgres`: migrations, SQL editor) and `service_role` (never used by the app) are
-- separate recovery accounts and keep full privileges.
--
-- Every public function is SECURITY INVOKER and starts with private.require_admin_aal2().
-- Where a function must do something the caller's privileges don't allow (write the audit log,
-- write a protected column, read private media columns, read every storage object), it calls a
-- SECURITY DEFINER helper in the private schema, which the Data API does not expose and which
-- checks aal2 again.
--
-- Error codes (in addition to those of migration 9):
--   23514  a media, path, reference or ownership rule was broken
--   23503  media still in use (or an original that still has derived files)
--   55000  AM9: the migration refuses to run on non-empty media tables or buckets

-- ── 0. AM9: refuse to run unless the media tables and buckets are empty ───────────────────
-- 10b drops manga_pages and imposes new media rules; rows written before it would be lost or
-- would break the new rules. The check is a function so pgTAP can test it; it stays private.
create function private.assert_media_empty()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_manga_pages boolean := false;
begin
  -- manga_pages no longer exists once 10b has run, so it is read only if it is there.
  if to_regclass('public.manga_pages') is not null then
    execute format('select exists (select 1 from %I.%I)', 'public', 'manga_pages')
      into v_manga_pages;
  end if;
  if v_manga_pages
     or exists (select 1 from public.media)
     or exists (select 1 from storage.objects
                where bucket_id in ('media-private', 'media-public')) then
    raise exception 'Migration 10b needs empty media tables and media buckets.'
      using errcode = '55000';
  end if;
end;
$$;
revoke all on function private.assert_media_empty() from public, anon, authenticated;
select private.assert_media_empty();

-- ── 1. Media: roles, ownership, file types, paths ─────────────────────────────────────────
-- AM1: work media is never in the public bucket, so public_path goes. Readers get derived
-- files through publication-aware storage RLS (section 11) and the app's media route.
drop policy "media: public files, or admin" on public.media;
alter table public.media drop column public_path;

alter table public.media
  add column role public.media_role not null default 'original',
  add column original_id uuid,
  add column work_id uuid references public.works (id) on delete cascade,
  add column filename text check (private.is_clean_text(filename, 255));

-- "No action" (checked at the end of the statement): an original with derived files cannot be
-- deleted on its own, but permanently deleting a work removes both together.
alter table public.media
  add constraint media_original_id_fkey foreign key (original_id) references public.media (id);
create index media_original_id_idx on public.media (original_id);
create index media_work_id_idx on public.media (work_id);

-- Replace the Phase 2 MIME checks (their names were generated) with the new rules.
do $$
declare
  r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.media'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%mime%'
  loop
    execute format('alter table public.media drop constraint %I', r.conname);
  end loop;
end;
$$;

-- The file extension of each allowed MIME type (one per type).
create function private.media_ext(p_mime text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_mime
    when 'image/jpeg' then 'jpg'
    when 'image/png' then 'png'
    when 'image/webp' then 'webp'
    when 'image/avif' then 'avif'
    when 'application/pdf' then 'pdf'
    when 'text/html' then 'html'
    when 'image/svg+xml' then 'svg'
    when 'application/json' then 'json'
  end;
$$;
revoke all on function private.media_ext(text) from public, anon, authenticated;
grant execute on function private.media_ext(text) to authenticated, service_role;

alter table public.media
  add constraint media_kind_mime check (
    case kind
      when 'image' then mime in ('image/jpeg', 'image/png', 'image/webp', 'image/avif')
      when 'pdf' then mime = 'application/pdf'
      when 'html' then mime = 'text/html'
      when 'svg' then mime = 'image/svg+xml'
      when 'page_tree' then mime = 'application/json'
      else false
    end),
  add constraint media_role_kind check (
    case role
      when 'original' then kind in ('image', 'pdf', 'html', 'svg')
      when 'variant' then kind in ('image', 'pdf')
      when 'page_tree' then kind = 'page_tree'
      else false
    end),
  add constraint media_original_link check ((role = 'original') = (original_id is null)),
  add constraint media_not_own_original check (original_id is distinct from id),
  -- Media without a work is a shared image (e.g. a cover used by several works).
  add constraint media_shared_images_only check (work_id is not null or kind = 'image'),
  -- Every file is named by its own media id, with the extension of its MIME type: originals
  -- under originals/, everything derived from them (image widths, PDF copy, page JSON) under
  -- derived/. The media route can find a file from the id alone.
  add constraint media_private_path_shape check (
    private_path = case when role = 'original' then 'originals/' else 'derived/' end
                   || id::text || '.' || private.media_ext(mime));

-- A derived file belongs to the same work as its original, and page trees come from HTML.
create function private.media_check_original()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_original public.media;
begin
  if new.original_id is null then
    return new;
  end if;
  select * into v_original from public.media where id = new.original_id;
  if not found or v_original.role <> 'original' then
    raise exception 'A derived file must point to an original.' using errcode = '23514';
  end if;
  if new.work_id is distinct from v_original.work_id then
    raise exception 'A derived file belongs to the work of its original.' using errcode = '23514';
  end if;
  if new.role = 'page_tree' and v_original.kind <> 'html' then
    raise exception 'Page trees are imported from HTML originals.' using errcode = '23514';
  end if;
  if new.role = 'variant' and new.kind = 'pdf' and v_original.kind <> 'pdf' then
    raise exception 'A PDF copy comes from a PDF original.' using errcode = '23514';
  end if;
  if new.role = 'variant' and new.kind = 'image' and v_original.kind not in ('image', 'svg') then
    raise exception 'An image variant comes from an image or SVG original.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger media_check_original before insert or update on public.media
  for each row execute function private.media_check_original();

-- ── 2. Parts (FR-26: parts → chapters → pages); optional for every work ───────────────────
create table public.work_parts (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id) on delete cascade,
  position integer not null check (position >= 1),
  slug text not null check (private.is_slug(slug)),
  title text not null check (char_length(title) >= 1 and private.is_clean_text(title, 300)),
  cover_media_id uuid references public.media (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint work_parts_position_key unique (work_id, position) deferrable initially deferred,
  constraint work_parts_slug_key unique (work_id, slug),
  -- Target of the chapters' (part_id, work_id) key: a chapter's part is always of its own work.
  constraint work_parts_id_work_key unique (id, work_id)
);
create index work_parts_cover_media_id_idx on public.work_parts (cover_media_id);
create trigger work_parts_updated_at before update on public.work_parts
  for each row execute function extensions.moddatetime(updated_at);

alter table public.work_sections
  add column part_id uuid,
  add column cover_media_id uuid references public.media (id) on delete set null;
alter table public.work_sections
  add constraint work_sections_part_fkey foreign key (part_id, work_id)
    references public.work_parts (id, work_id) on delete set null (part_id);
create index work_sections_part_id_work_id_idx on public.work_sections (part_id, work_id);
create index work_sections_cover_media_id_idx on public.work_sections (cover_media_id);

-- ── 3. Manga documents: separate draft and published fields ───────────────────────────────
-- Structural guard only; the server validates the full document with zod (pages, overlays,
-- limits) and builds `media` from the pages (requirement R1). `media` lists every media id the
-- document uses, so references can be checked here.
create function private.is_manga_doc(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- CASE, not AND: the array functions below must only ever see arrays.
  select p is null or case
    when jsonb_typeof(p) <> 'object' or p ->> 'type' is distinct from 'manga'
      or jsonb_typeof(p -> 'pages') is distinct from 'array'
      or jsonb_typeof(coalesce(p -> 'media', '[]'::jsonb)) <> 'array' then false
    else
    jsonb_array_length(p -> 'pages') <= 500
    and jsonb_array_length(coalesce(p -> 'media', '[]'::jsonb)) <= 5000
    and octet_length(p::text) <= 2000000
    and not exists (
      select 1 from jsonb_array_elements(coalesce(p -> 'media', '[]'::jsonb)) m
      where jsonb_typeof(m) <> 'string'
         or m #>> '{}' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    and not exists (
      select 1 from jsonb_array_elements(p -> 'pages') pg
      where jsonb_typeof(pg) <> 'object'
         or jsonb_typeof(pg -> 'id') is distinct from 'string'
         or pg ->> 'id' !~ '^[A-Za-z0-9_-]{1,64}$')
    and (select count(*) = count(distinct pg ->> 'id') from jsonb_array_elements(p -> 'pages') pg)
  end;
$$;
revoke all on function private.is_manga_doc(jsonb) from public, anon, authenticated;
grant execute on function private.is_manga_doc(jsonb) to anon, authenticated, service_role;

-- The fingerprint an import confirmation is bound to (jsonb text is canonical).
create function private.manga_doc_sha256(p jsonb)
returns text
language sql
immutable
set search_path = ''
as $$ select encode(sha256(convert_to(p::text, 'UTF8')), 'hex'); $$;
revoke all on function private.manga_doc_sha256(jsonb) from public, anon, authenticated;
grant execute on function private.manga_doc_sha256(jsonb) to authenticated, service_role;

alter table public.work_section_drafts
  add column manga_doc jsonb check (private.is_manga_doc(manga_doc)),
  add column import_confirmed_version integer,
  add column import_confirmed_sha256 text check (import_confirmed_sha256 ~ '^[0-9a-f]{64}$'),
  add column import_warnings_acknowledged boolean not null default false,
  add column import_confirmed_by uuid references auth.users (id) on delete set null,
  add column import_confirmed_at timestamptz;
create index work_section_drafts_import_confirmed_by_idx
  on public.work_section_drafts (import_confirmed_by);
alter table public.work_sections
  add column published_manga_doc jsonb check (private.is_manga_doc(published_manga_doc));

-- AM7: a manga revision keeps its pages in manga_doc and has no text document.
alter table public.work_revisions
  add column manga_doc jsonb check (private.is_manga_doc(manga_doc));
alter table public.work_revisions alter column doc drop not null;
alter table public.work_revisions
  add constraint work_revisions_content check (doc is not null or manga_doc is not null);

-- AM2: the confirmation belongs to one exact draft. Any change to the pages withdraws it, and
-- a new draft row never starts confirmed (also on insert).
create function private.manga_draft_confirmation_reset()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.manga_doc is distinct from old.manga_doc then
    new.import_confirmed_version := null;
    new.import_confirmed_sha256 := null;
    new.import_warnings_acknowledged := false;
    new.import_confirmed_by := null;
    new.import_confirmed_at := null;
  end if;
  return new;
end;
$$;
revoke all on function private.manga_draft_confirmation_reset() from public, anon, authenticated;
create trigger work_section_drafts_confirmation_reset
  before insert or update on public.work_section_drafts
  for each row execute function private.manga_draft_confirmation_reset();

-- F6: manga and illustrated chapters have pages, never text; other chapters never have pages.
-- Covers the text save and restore functions of migration 9 and direct writes alike.
create function private.draft_kind_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind public.work_kind;
begin
  select w.kind into v_kind from public.work_sections s
  join public.works w on w.id = s.work_id where s.id = new.section_id;
  if v_kind in ('manga', 'illustrated') then
    if new.manga_doc is null
       or (tg_op = 'INSERT' and new.doc is distinct from '{"type":"doc","content":[]}'::jsonb)
       or (tg_op = 'UPDATE' and new.doc is distinct from old.doc) then
      raise exception 'Manga and illustrated chapters have pages, not text.' using errcode = '22023';
    end if;
  elsif new.manga_doc is not null then
    raise exception 'Only manga and illustrated chapters have pages.' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger work_section_drafts_kind_guard before insert or update on public.work_section_drafts
  for each row execute function private.draft_kind_guard();

-- ── 4. References: media used by a work belong to that work (or are shared images) ────────
create function private.media_usable_by(p_media_id uuid, p_work_id uuid, p_kind public.media_kind)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.media m
    where m.id = p_media_id and m.role = 'original' and m.kind = p_kind
      and (m.work_id is null or m.work_id = p_work_id)
  );
$$;

create function private.check_work_media()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.cover_media_id is not null
     and not private.media_usable_by(new.cover_media_id, new.id, 'image') then
    raise exception 'A cover is an image original of this work or a shared image.'
      using errcode = '23514';
  end if;
  if new.pdf_media_id is not null
     and not private.media_usable_by(new.pdf_media_id, new.id, 'pdf') then
    raise exception 'The PDF is a PDF original of this work.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger works_check_media before insert or update of cover_media_id, pdf_media_id
  on public.works for each row execute function private.check_work_media();

-- Collections and parts/chapters: collections take shared images only; parts and chapters
-- take images of their own work (or shared ones).
create function private.check_cover_media()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.cover_media_id is null then
    return new;
  end if;
  if tg_table_name = 'collections' then
    if not private.media_usable_by(new.cover_media_id, null, 'image') then
      raise exception 'A collection cover is a shared image.' using errcode = '23514';
    end if;
  elsif not private.media_usable_by(new.cover_media_id, new.work_id, 'image') then
    raise exception 'A cover is an image original of this work or a shared image.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger collections_check_media before insert or update of cover_media_id
  on public.collections for each row execute function private.check_cover_media();
create trigger work_parts_check_media before insert or update of cover_media_id, work_id
  on public.work_parts for each row execute function private.check_cover_media();
create trigger work_sections_check_media before insert or update of cover_media_id, work_id
  on public.work_sections for each row execute function private.check_cover_media();

-- Every media id a manga document lists exists and belongs to the chapter's work.
create function private.manga_doc_refs_ok(p_doc jsonb, p_work_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_doc is null or not exists (
    select 1 from jsonb_array_elements_text(coalesce(p_doc -> 'media', '[]'::jsonb)) ref(id)
    where not exists (
      select 1 from public.media m where m.id = ref.id::uuid and m.work_id = p_work_id
    )
  );
$$;

-- Drafts, published editions and (AM6) revisions: references are re-checked on every write.
create function private.check_manga_refs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_work_id uuid;
  v_doc jsonb;
begin
  if tg_table_name = 'work_section_drafts' then
    select s.work_id into v_work_id from public.work_sections s where s.id = new.section_id;
    v_doc := new.manga_doc;
  elsif tg_table_name = 'work_revisions' then
    v_work_id := new.work_id;
    v_doc := new.manga_doc;
  else
    v_work_id := new.work_id;
    v_doc := new.published_manga_doc;
  end if;
  if not private.manga_doc_refs_ok(v_doc, v_work_id) then
    raise exception 'The pages use media of another work, or media that does not exist.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger work_section_drafts_check_refs before insert or update of manga_doc, section_id
  on public.work_section_drafts for each row execute function private.check_manga_refs();
create trigger work_sections_check_refs before insert or update of published_manga_doc, work_id
  on public.work_sections for each row execute function private.check_manga_refs();
create trigger work_revisions_check_refs before insert or update of manga_doc, work_id
  on public.work_revisions for each row execute function private.check_manga_refs();

-- Media still in use cannot be deleted (covers, PDFs, pages of drafts, published editions or
-- revisions). Permanently deleting a work removes its own media with it: by then the work row
-- is gone, and no other work can reference that media (ownership is fixed, section 5a).
create function private.media_before_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ref text := old.id::text;
begin
  if old.work_id is not null and not exists (select 1 from public.works where id = old.work_id) then
    return old;
  end if;
  if exists (select 1 from public.works where cover_media_id = old.id or pdf_media_id = old.id)
     or exists (select 1 from public.collections where cover_media_id = old.id)
     or exists (select 1 from public.work_parts where cover_media_id = old.id)
     or exists (select 1 from public.work_sections where cover_media_id = old.id
                  or coalesce(published_manga_doc -> 'media', '[]'::jsonb) ? v_ref)
     or exists (select 1 from public.work_section_drafts
                where coalesce(manga_doc -> 'media', '[]'::jsonb) ? v_ref)
     or exists (select 1 from public.work_revisions
                where coalesce(manga_doc -> 'media', '[]'::jsonb) ? v_ref) then
    raise exception 'This file is still used.' using errcode = '23503';
  end if;
  return old;
end;
$$;
create trigger media_before_delete before delete on public.media
  for each row execute function private.media_before_delete();

revoke all on function private.media_check_original(), private.media_usable_by(uuid, uuid, public.media_kind),
  private.check_work_media(), private.check_cover_media(), private.manga_doc_refs_ok(jsonb, uuid),
  private.check_manga_refs(), private.media_before_delete(), private.draft_kind_guard()
  from public, anon, authenticated;

-- ── 5. Visibility ─────────────────────────────────────────────────────────────────────────
-- A part is visible only while its work is public and it holds at least one public chapter.
create function private.is_part_public(p_part_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.work_sections s
    where s.part_id = p_part_id and private.is_section_public(s.id)
  );
$$;

-- AM1: a media row is servable to readers only while it is a DERIVED file (never an original)
-- AND something public uses it right now: a public work's cover or PDF (through the original
-- the file was made from), a public collection's or part's cover, a public chapter's cover, or
-- the published edition of a public chapter (by the file's own id). Draft, scheduled,
-- unpublished and trashed content therefore never makes its media servable, and a draft-only
-- replacement does not change what the published edition uses.
create function private.is_media_public(p_media_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with m as (
    select id, original_id as root from public.media
    where id = p_media_id and role <> 'original'
  )
  select exists (
      select 1 from m join public.works w on w.cover_media_id = m.root or w.pdf_media_id = m.root
      where private.is_work_public(w.id))
    or exists (
      select 1 from m join public.collections c on c.cover_media_id = m.root
      where private.is_collection_public(c.id))
    or exists (
      select 1 from m join public.work_parts p on p.cover_media_id = m.root
      where private.is_part_public(p.id))
    or exists (
      select 1 from m join public.work_sections s
        on s.cover_media_id = m.root
        or coalesce(s.published_manga_doc -> 'media', '[]'::jsonb) ? m.id::text
      where private.is_section_public(s.id));
$$;

revoke all on function private.is_part_public(uuid), private.is_media_public(uuid)
  from public, anon, authenticated;
grant execute on function private.is_part_public(uuid), private.is_media_public(uuid)
  to anon, authenticated, service_role;

create policy "media: servable files in use, or admin"
  on public.media for select to anon, authenticated
  using (
    (role <> 'original' and private.is_media_public(id))
    or (select private.is_admin_aal2())
  );

-- OI-22: the location of files and other admin-only details are not readable through the Data
-- API at all; the administrator reads them through public.admin_media_details().
revoke select on public.media from anon, authenticated;
grant select (id, kind, role, mime, bytes, width, height, pages, variants,
              alt_text_ne, alt_text_en, created_at, updated_at)
  on public.media to anon, authenticated;

alter table public.work_parts enable row level security;
revoke all on public.work_parts from anon, authenticated;
grant select on public.work_parts to anon;
grant select, insert, delete on public.work_parts to authenticated;
grant update (position, slug, title, cover_media_id) on public.work_parts to authenticated;
create policy "work_parts: public, or admin" on public.work_parts
  for select to anon, authenticated
  using (private.is_part_public(id) or (select private.is_admin_aal2()));
create policy "work_parts: admin inserts" on public.work_parts for insert to authenticated
  with check ((select private.is_admin_aal2()));
create policy "work_parts: admin updates" on public.work_parts for update to authenticated
  using ((select private.is_admin_aal2())) with check ((select private.is_admin_aal2()));
create policy "work_parts: admin deletes" on public.work_parts for delete to authenticated
  using ((select private.is_admin_aal2()));

-- ── 5a. Tier 1 column privileges (review §4; AM2, AM3, AM5) ───────────────────────────────
-- The application administrator can no longer write these columns directly: the import
-- confirmation, the published manga edition, the identity of a media file (owner, original,
-- role, kind, path, fingerprint, type, size) and which work a chapter, part or draft belongs
-- to. They are written only by the controlled functions below (private helpers) or by the
-- database owner. Every other column keeps its previous rights.
revoke update on public.media from authenticated;
grant update (filename, width, height, pages, variants, alt_text_ne, alt_text_en)
  on public.media to authenticated;

revoke insert, update on public.work_sections from authenticated;
grant insert (work_id, position, slug, status, title, published_doc, reading_minutes,
              published_at, part_id, cover_media_id)
  on public.work_sections to authenticated;
grant update (position, slug, status, title, published_doc, reading_minutes, published_at,
              deleted_at, part_id, cover_media_id)
  on public.work_sections to authenticated;

revoke insert, update on public.work_section_drafts from authenticated;
grant insert (section_id, title, doc, manga_doc) on public.work_section_drafts to authenticated;
grant update (title, doc, manga_doc, version) on public.work_section_drafts to authenticated;

-- ── 6. manga_pages is replaced by the pages inside chapter documents (DATABASE.md L-2) ───
-- Empty (checked by section 0); no function, view or application code uses it.
drop table public.manga_pages;

-- ── 7. Chapters for manga and illustrated works ───────────────────────────────────────────
create or replace function public.create_section(p_work_id uuid, p_title text, p_slug text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_work public.works;
  v_id uuid;
begin
  perform private.require_admin_aal2();
  select * into v_work from public.works where id = p_work_id and deleted_at is null for update;
  if not found then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  if v_work.kind not in ('story', 'essay', 'manga', 'illustrated') then
    raise exception 'Only stories, essays, manga and illustrated works have chapters.'
      using errcode = '22023';
  end if;

  insert into public.work_sections (work_id, position, slug, status)
  values (
    p_work_id,
    coalesce((select max(s.position) from public.work_sections s where s.work_id = p_work_id), 0) + 1,
    p_slug,
    'draft'
  )
  returning id into v_id;
  insert into public.work_section_drafts (section_id, title, manga_doc)
  values (v_id, p_title,
          case when v_work.kind in ('manga', 'illustrated')
               then '{"type":"manga","pages":[],"media":[]}'::jsonb end);
  return v_id;
end;
$$;

-- Saving a manga chapter draft: version-checked like text drafts; each change keeps a revision.
create function public.save_manga_draft(
  p_section_id uuid,
  p_expected_version integer,
  p_title text,
  p_manga_doc jsonb
)
returns table (outcome text, new_version integer, saved_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_draft public.work_section_drafts;
  v_work public.works;
begin
  perform private.require_admin_aal2();
  select w.* into v_work from public.works w
  join public.work_sections s on s.work_id = w.id
  where s.id = p_section_id and s.deleted_at is null and w.deleted_at is null;
  if not found then
    raise exception 'Chapter not found.' using errcode = 'P0002';
  end if;
  if v_work.kind not in ('manga', 'illustrated') or p_manga_doc is null then
    raise exception 'Only manga and illustrated chapters have pages.' using errcode = '22023';
  end if;
  select * into v_draft from public.work_section_drafts d
  where d.section_id = p_section_id for update;
  if not found then
    raise exception 'Chapter draft not found.' using errcode = 'P0002';
  end if;
  if v_draft.version is distinct from p_expected_version then
    return query select 'conflict'::text, v_draft.version, v_draft.updated_at;
    return;
  end if;
  if v_draft.title = p_title and v_draft.manga_doc = p_manga_doc then
    return query select 'saved'::text, v_draft.version, v_draft.updated_at;
    return;
  end if;

  update public.work_section_drafts d
  set title = p_title, manga_doc = p_manga_doc, version = d.version + 1
  where d.section_id = p_section_id
  returning * into v_draft;

  insert into public.work_revisions (work_id, section_id, title, manga_doc, reason)
  values (v_work.id, p_section_id, v_draft.title, v_draft.manga_doc, 'manual');

  return query select 'saved'::text, v_draft.version, v_draft.updated_at;
end;
$$;

-- AM2: the author confirms the imported appearance of exactly this draft. The confirmation
-- columns can be written only here; who confirmed, when, which version and which fingerprint
-- are recorded and audited. (The database proves who confirmed which content; it cannot
-- prove that a person looked at it: the app calls this only from the review screen.)
create function private.confirm_manga_import_apply(
  p_section_id uuid,
  p_expected_version integer,
  p_acknowledge_warnings boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_draft public.work_section_drafts;
  v_work_id uuid;
  v_warnings integer;
  v_sha text;
begin
  perform private.require_admin_aal2();
  select s.work_id into v_work_id from public.work_sections s
  join public.works w on w.id = s.work_id
  where s.id = p_section_id and s.deleted_at is null and w.deleted_at is null
    and w.kind in ('manga', 'illustrated');
  select * into v_draft from public.work_section_drafts where section_id = p_section_id for update;
  if v_work_id is null or v_draft.section_id is null or v_draft.manga_doc is null then
    raise exception 'Manga chapter not found.' using errcode = 'P0002';
  end if;
  if v_draft.version is distinct from p_expected_version then
    raise exception 'The chapter changed since it was reviewed.' using errcode = 'PT409';
  end if;
  v_warnings := coalesce(jsonb_array_length(v_draft.manga_doc -> 'import' -> 'warnings'), 0);
  if v_warnings > 0 and not coalesce(p_acknowledge_warnings, false) then
    raise exception 'Review and acknowledge the import warnings first.' using errcode = '22023';
  end if;
  v_sha := private.manga_doc_sha256(v_draft.manga_doc);
  update public.work_section_drafts set
    import_confirmed_version = v_draft.version,
    import_confirmed_sha256 = v_sha,
    import_warnings_acknowledged = v_warnings > 0,
    import_confirmed_by = auth.uid(),
    import_confirmed_at = now()
  where section_id = p_section_id;
  perform private.audit('manga.import_confirmed', 'work_sections', p_section_id,
    jsonb_build_object('work_id', v_work_id, 'version', v_draft.version, 'sha256', v_sha,
                       'warnings', v_warnings));
end;
$$;

create function public.confirm_manga_import(
  p_section_id uuid,
  p_expected_version integer,
  p_acknowledge_warnings boolean
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  perform private.confirm_manga_import_apply(p_section_id, p_expected_version,
                                             p_acknowledge_warnings);
end;
$$;

-- AM3/AM4: publishing a manga chapter. The published edition is written only here. It is the
-- confirmed draft without its `import` block (warnings, source details stay private), and
-- every file it lists must be a derived file whose stored object exists (R3).
create function private.publish_manga_section(p_section_id uuid, p_expected_version integer)
returns public.work_sections
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_draft public.work_section_drafts;
  v_section public.work_sections;
begin
  perform private.require_admin_aal2();
  select s.* into v_section from public.work_sections s
  join public.works w on w.id = s.work_id
  where s.id = p_section_id and s.deleted_at is null and w.deleted_at is null
    and w.kind in ('manga', 'illustrated')
  for update of s;
  if not found then
    raise exception 'Chapter not found.' using errcode = 'P0002';
  end if;
  select * into v_draft from public.work_section_drafts where section_id = p_section_id for update;
  if not found then
    raise exception 'Chapter has no draft to publish.' using errcode = 'P0002';
  end if;
  if v_draft.version is distinct from p_expected_version then
    raise exception 'The chapter changed since it was previewed.' using errcode = 'PT409';
  end if;
  if v_draft.manga_doc is null or jsonb_array_length(v_draft.manga_doc -> 'pages') = 0 then
    raise exception 'There are no pages to publish.' using errcode = '22023';
  end if;
  if v_draft.import_confirmed_version is distinct from v_draft.version
     or v_draft.import_confirmed_sha256 is distinct from private.manga_doc_sha256(v_draft.manga_doc)
     or v_draft.import_confirmed_by is null then
    raise exception 'Confirm the imported pages of this version before publishing.'
      using errcode = '22023';
  end if;
  if coalesce(jsonb_array_length(v_draft.manga_doc -> 'import' -> 'warnings'), 0) > 0
     and not v_draft.import_warnings_acknowledged then
    raise exception 'Review and acknowledge the import warnings first.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements_text(coalesce(v_draft.manga_doc -> 'media', '[]'::jsonb)) ref(id)
    join public.media m on m.id = ref.id::uuid
    where m.role = 'original'
       or not exists (select 1 from storage.objects o
                      where o.bucket_id = 'media-private' and o.name = m.private_path
                        and o.metadata ->> 'mimetype' = m.mime)
  ) then
    raise exception 'Some pages use files that are not ready to be shown.' using errcode = '22023';
  end if;

  update public.work_sections set
    title = v_draft.title,
    published_manga_doc = v_draft.manga_doc - 'import',
    status = 'published',
    published_at = coalesce(published_at, now())
  where id = p_section_id
  returning * into v_section;

  insert into public.work_revisions (work_id, section_id, title, manga_doc, reason)
  values (v_section.work_id, p_section_id, v_draft.title, v_draft.manga_doc, 'publish');
  return v_section;
end;
$$;

-- publish_section: text chapters exactly as in migration 9; manga chapters go to the helper.
create or replace function public.publish_section(p_section_id uuid, p_expected_version integer)
returns public.work_sections
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_draft public.work_section_drafts;
  v_section public.work_sections;
  v_kind public.work_kind;
begin
  perform private.require_admin_aal2();

  select w.kind into v_kind from public.work_sections s
  join public.works w on w.id = s.work_id where s.id = p_section_id;
  if v_kind in ('manga', 'illustrated') then
    return private.publish_manga_section(p_section_id, p_expected_version);
  end if;

  select s.* into v_section from public.work_sections s
  join public.works w on w.id = s.work_id
  where s.id = p_section_id and s.deleted_at is null and w.deleted_at is null
  for update of s;
  if not found then
    raise exception 'Chapter not found.' using errcode = 'P0002';
  end if;
  select * into v_draft from public.work_section_drafts where section_id = p_section_id for update;
  if not found then
    raise exception 'Chapter has no draft to publish.' using errcode = 'P0002';
  end if;
  if v_draft.version is distinct from p_expected_version then
    raise exception 'The chapter changed since it was previewed.' using errcode = 'PT409';
  end if;
  if private.doc_is_blank(v_draft.doc) then
    raise exception 'There is no text to publish.' using errcode = '22023';
  end if;

  update public.work_sections set
    title = v_draft.title,
    published_doc = v_draft.doc,
    status = 'published',
    published_at = coalesce(published_at, now())
  where id = p_section_id
  returning * into v_section;

  insert into public.work_revisions (work_id, section_id, title, doc, reason)
  values (v_section.work_id, p_section_id, v_draft.title, v_draft.doc, 'publish');

  return v_section;
end;
$$;

-- AM7: restoring a revision. Text chapters exactly as in migration 9 (now refusing a revision
-- without text); manga chapters restore the pages into the private draft only: version check,
-- the current pages kept as `before_restore`, the confirmation withdrawn (trigger), the
-- references re-checked (trigger); any failure leaves everything as it was.
create or replace function public.restore_section_revision(
  p_section_id uuid,
  p_revision_id uuid,
  p_expected_version integer
)
returns table (outcome text, new_version integer, saved_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_draft public.work_section_drafts;
  v_revision public.work_revisions;
  v_kind public.work_kind;
begin
  perform private.require_admin_aal2();

  select * into v_draft from public.work_section_drafts d
  where d.section_id = p_section_id for update;
  if not found then
    raise exception 'Chapter draft not found.' using errcode = 'P0002';
  end if;
  select * into v_revision from public.work_revisions r
  where r.id = p_revision_id and r.section_id = p_section_id;
  if not found then
    raise exception 'Revision not found.' using errcode = 'P0002';
  end if;
  if v_draft.version is distinct from p_expected_version then
    return query select 'conflict'::text, v_draft.version, v_draft.updated_at;
    return;
  end if;
  select w.kind into v_kind from public.work_sections s
  join public.works w on w.id = s.work_id where s.id = p_section_id;

  if v_kind in ('manga', 'illustrated') then
    if v_revision.manga_doc is null then
      raise exception 'This version has no pages.' using errcode = '22023';
    end if;
    insert into public.work_revisions (work_id, section_id, title, manga_doc, reason)
    values (v_revision.work_id, p_section_id, v_draft.title, v_draft.manga_doc, 'before_restore');
    update public.work_section_drafts d
    set title = coalesce(v_revision.title, v_draft.title), manga_doc = v_revision.manga_doc,
        version = d.version + 1
    where d.section_id = p_section_id
    returning * into v_draft;
    return query select 'restored'::text, v_draft.version, v_draft.updated_at;
    return;
  end if;

  if v_revision.doc is null then
    raise exception 'This version has no text.' using errcode = '22023';
  end if;
  insert into public.work_revisions (work_id, section_id, title, doc, reason)
  values (v_revision.work_id, p_section_id, v_draft.title, v_draft.doc, 'before_restore');

  update public.work_section_drafts d
  set title = coalesce(v_revision.title, v_draft.title), doc = v_revision.doc,
      version = d.version + 1
  where d.section_id = p_section_id
  returning * into v_draft;

  return query select 'restored'::text, v_draft.version, v_draft.updated_at;
end;
$$;

-- ── 8. Reordering, audited (OI-30) ────────────────────────────────────────────────────────
-- Each move is done by a SECURITY DEFINER helper in `private` that performs the swap AND writes
-- the audit entry in the same transaction. The audit entry can only come from a real move:
-- private.audit() stays closed to every API role, a move at an end returns false before writing
-- anything, and any error rolls back the swap and its entry together. The helpers are not
-- exposed by the Data API (only `public` is) and re-check aal2. Entries hold identifiers and
-- positions only, never titles or text.

create function private.move_section_audited(p_section_id uuid, p_direction integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_section public.work_sections;
  v_other public.work_sections;
begin
  perform private.require_admin_aal2();
  if p_direction is null or p_direction not in (-1, 1) then
    raise exception 'Direction must be -1 or 1.' using errcode = '22023';
  end if;

  select * into v_section from public.work_sections where id = p_section_id and deleted_at is null;
  if not found then
    raise exception 'Chapter not found.' using errcode = 'P0002';
  end if;
  perform 1 from public.work_sections where work_id = v_section.work_id for update;

  select * into v_other from public.work_sections s
  where s.work_id = v_section.work_id and s.deleted_at is null
    and case when p_direction < 0 then s.position < v_section.position
             else s.position > v_section.position end
  order by case when p_direction < 0 then -s.position else s.position end
  limit 1;
  if not found then
    return false;
  end if;

  update public.work_sections set position = v_other.position where id = v_section.id;
  update public.work_sections set position = v_section.position where id = v_other.id;
  perform private.audit('section.moved', 'work_sections', v_section.id, jsonb_build_object(
    'work_id', v_section.work_id, 'from', v_section.position, 'to', v_other.position,
    'swapped_with', v_other.id));
  return true;
end;
$$;

create or replace function public.move_section(p_section_id uuid, p_direction integer)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return private.move_section_audited(p_section_id, p_direction);
end;
$$;

create function private.move_collection_item_audited(
  p_collection_id uuid,
  p_work_id uuid,
  p_direction integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.collection_items;
  v_other public.collection_items;
begin
  perform private.require_admin_aal2();
  if p_direction is null or p_direction not in (-1, 1) then
    raise exception 'Direction must be -1 or 1.' using errcode = '22023';
  end if;
  perform 1 from public.collections where id = p_collection_id for update;

  select * into v_item from public.collection_items
  where collection_id = p_collection_id and work_id = p_work_id;
  if not found then
    raise exception 'Entry not found.' using errcode = 'P0002';
  end if;
  select * into v_other from public.collection_items i
  where i.collection_id = p_collection_id
    and case when p_direction < 0 then i.position < v_item.position
             else i.position > v_item.position end
  order by case when p_direction < 0 then -i.position else i.position end
  limit 1;
  if not found then
    return false;
  end if;

  update public.collection_items set position = v_other.position
  where collection_id = p_collection_id and work_id = v_item.work_id;
  update public.collection_items set position = v_item.position
  where collection_id = p_collection_id and work_id = v_other.work_id;
  perform private.audit('collection.item_moved', 'collections', p_collection_id,
    jsonb_build_object('work_id', v_item.work_id, 'from', v_item.position,
                       'to', v_other.position, 'swapped_with', v_other.work_id));
  return true;
end;
$$;

create or replace function public.move_collection_item(
  p_collection_id uuid,
  p_work_id uuid,
  p_direction integer
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return private.move_collection_item_audited(p_collection_id, p_work_id, p_direction);
end;
$$;

-- Pages live in the draft document, so moving one is a version-checked draft edit: it bumps
-- the version and (through the trigger above) withdraws the import confirmation. The published
-- edition is a separate field and never changes here. The transaction-local setting tells the
-- reorder trigger (AM8, section 12) that this change already has its own, more precise entry;
-- it cannot be set through the Data API.
create function private.move_manga_page_audited(
  p_section_id uuid,
  p_page_id text,
  p_direction integer,
  p_expected_version integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_draft public.work_section_drafts;
  v_work_id uuid;
  v_pages jsonb;
  v_from integer;
  v_to integer;
  v_page jsonb;
  v_other jsonb;
begin
  perform private.require_admin_aal2();
  if p_direction is null or p_direction not in (-1, 1) then
    raise exception 'Direction must be -1 or 1.' using errcode = '22023';
  end if;

  select s.work_id into v_work_id from public.work_sections s
  join public.works w on w.id = s.work_id
  where s.id = p_section_id and s.deleted_at is null and w.deleted_at is null;
  select * into v_draft from public.work_section_drafts where section_id = p_section_id for update;
  if v_work_id is null or v_draft.section_id is null or v_draft.manga_doc is null then
    raise exception 'Manga chapter not found.' using errcode = 'P0002';
  end if;
  if v_draft.version is distinct from p_expected_version then
    raise exception 'The chapter changed since it was loaded.' using errcode = 'PT409';
  end if;

  v_pages := v_draft.manga_doc -> 'pages';
  select e.ord - 1 into v_from
  from jsonb_array_elements(v_pages) with ordinality e(page, ord)
  where e.page ->> 'id' = p_page_id;
  if v_from is null then
    raise exception 'Page not found.' using errcode = 'P0002';
  end if;
  v_to := v_from + p_direction;
  if v_to < 0 or v_to >= jsonb_array_length(v_pages) then
    return false;
  end if;

  v_page := v_pages -> v_from;
  v_other := v_pages -> v_to;
  v_pages := jsonb_set(jsonb_set(v_pages, array[v_from::text], v_other), array[v_to::text], v_page);

  perform set_config('literary.manga_page_move', 'on', true);
  update public.work_section_drafts set
    manga_doc = jsonb_set(manga_doc, '{pages}', v_pages),
    version = version + 1
  where section_id = p_section_id;
  perform set_config('literary.manga_page_move', 'off', true);
  perform private.audit('manga.page_moved', 'work_sections', p_section_id, jsonb_build_object(
    'work_id', v_work_id, 'page_id', p_page_id, 'from', v_from + 1, 'to', v_to + 1,
    'swapped_with', v_other ->> 'id'));
  return true;
end;
$$;

create function public.move_manga_page(
  p_section_id uuid,
  p_page_id text,
  p_direction integer,
  p_expected_version integer
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return private.move_manga_page_audited(p_section_id, p_page_id, p_direction, p_expected_version);
end;
$$;

-- ── 9. Admin-only media details and storage usage ─────────────────────────────────────────
create function private.media_admin_details(p_ids uuid[])
returns table (id uuid, private_path text, filename text, sha256 text, original_id uuid,
               work_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return query
    select m.id, m.private_path, m.filename, m.sha256, m.original_id, m.work_id
    from public.media m where m.id = any (p_ids);
end;
$$;

create function public.admin_media_details(p_ids uuid[])
returns table (id uuid, private_path text, filename text, sha256 text, original_id uuid,
               work_id uuid)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return query select * from private.media_admin_details(p_ids);
end;
$$;

-- Requirement 7: actual use per bucket (from storage), for the dashboard.
create function private.media_storage_usage()
returns table (bucket text, objects bigint, bytes bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return query
    select b.id::text, count(o.id), coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
    from storage.buckets b
    left join storage.objects o on o.bucket_id = b.id
    group by b.id
    order by b.id;
end;
$$;

create function public.media_storage_usage()
returns table (bucket text, objects bigint, bytes bigint)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return query select * from private.media_storage_usage();
end;
$$;

-- ── 10. Privileges for the functions above ────────────────────────────────────────────────
revoke all on function
  private.move_section_audited(uuid, integer),
  private.move_collection_item_audited(uuid, uuid, integer),
  private.move_manga_page_audited(uuid, text, integer, integer),
  private.confirm_manga_import_apply(uuid, integer, boolean),
  private.publish_manga_section(uuid, integer),
  private.media_admin_details(uuid[]),
  private.media_storage_usage()
from public, anon, authenticated;
grant execute on function
  private.move_section_audited(uuid, integer),
  private.move_collection_item_audited(uuid, uuid, integer),
  private.move_manga_page_audited(uuid, text, integer, integer),
  private.confirm_manga_import_apply(uuid, integer, boolean),
  private.publish_manga_section(uuid, integer),
  private.media_admin_details(uuid[]),
  private.media_storage_usage()
to authenticated, service_role;

revoke all on function
  public.save_manga_draft(uuid, integer, text, jsonb),
  public.confirm_manga_import(uuid, integer, boolean),
  public.move_manga_page(uuid, text, integer, integer),
  public.admin_media_details(uuid[]),
  public.media_storage_usage()
from public, anon, authenticated;
grant execute on function
  public.save_manga_draft(uuid, integer, text, jsonb),
  public.confirm_manga_import(uuid, integer, boolean),
  public.move_manga_page(uuid, text, integer, integer),
  public.admin_media_details(uuid[]),
  public.media_storage_usage()
to authenticated;

-- ── 11. Storage (AM1): private bucket only, publication-aware reads ───────────────────────
-- media-private holds originals and derived files. media-public stays empty and unused in M5:
-- nobody but the database owner can write to it any more (no policy allows it).
update storage.buckets set allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'application/pdf',
  'text/html', 'image/svg+xml', 'application/json']
where id = 'media-private';

create function private.is_media_object_name(p_bucket text, p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_bucket = 'media-private' and p_name ~ (
    '^(originals/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|avif|pdf|html|svg)'
    || '|derived/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|avif|pdf|json))$');
$$;
revoke all on function private.is_media_object_name(text, text) from public, anon, authenticated;
grant execute on function private.is_media_object_name(text, text) to authenticated, service_role;

-- A stored object is readable by visitors only if it is a derived file, its media row is
-- servable (section 5) and its stored type is the row's type. The last condition (F11) means a
-- copied or moved HTML/SVG original can never be served under a derived name. This is the same
-- rule the app's media route relies on, so a direct Storage API request gets no more.
create function private.is_media_object_public(p_bucket text, p_name text, p_metadata jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_bucket = 'media-private' and p_name like 'derived/%' and exists (
    select 1 from public.media m
    where m.private_path = p_name and m.role <> 'original'
      and m.mime = p_metadata ->> 'mimetype'
      and private.is_media_public(m.id)
  );
$$;
revoke all on function private.is_media_object_public(text, text, jsonb)
  from public, anon, authenticated;
grant execute on function private.is_media_object_public(text, text, jsonb)
  to anon, authenticated, service_role;

drop policy "storage: admin reads media" on storage.objects;
create policy "storage: servable media, admin media, own avatar"
  on storage.objects for select to anon, authenticated
  using (
    private.is_media_object_public(bucket_id, name, metadata)
    or (bucket_id in ('media-private', 'media-public') and (select private.is_admin_aal2()))
    or (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  );

drop policy "storage: admin uploads media, readers upload own avatar" on storage.objects;
create policy "storage: admin uploads media, readers upload own avatar"
  on storage.objects for insert to authenticated
  with check (
    (bucket_id = 'media-private' and (select private.is_admin_aal2())
     and private.is_media_object_name(bucket_id, name))
    or (bucket_id = 'avatars'
        and name ~ ('^' || (select auth.uid())::text || '/avatar\.(jpg|png|webp)$'))
  );

drop policy "storage: admin updates media, readers update own avatar" on storage.objects;
create policy "storage: admin updates media, readers update own avatar"
  on storage.objects for update to authenticated
  using (
    (bucket_id = 'media-private' and (select private.is_admin_aal2()))
    or (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  )
  with check (
    (bucket_id = 'media-private' and (select private.is_admin_aal2())
     and private.is_media_object_name(bucket_id, name))
    or (bucket_id = 'avatars'
        and name ~ ('^' || (select auth.uid())::text || '/avatar\.(jpg|png|webp)$'))
  );

-- ── 12. Audit: parts, media, published manga editions, page order ─────────────────────────
create function private.audit_work_parts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.audit('part.created', 'work_parts', new.id,
      jsonb_build_object('work_id', new.work_id, 'slug', new.slug));
  elsif tg_op = 'DELETE' then
    perform private.audit('part.deleted', 'work_parts', old.id,
      jsonb_build_object('work_id', old.work_id, 'slug', old.slug));
  else
    perform private.audit('part.updated', 'work_parts', new.id,
      jsonb_build_object('work_id', new.work_id, 'slug', new.slug));
  end if;
  return null;
end;
$$;

create function private.audit_media()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.audit('media.created', 'media', new.id, jsonb_build_object(
      'work_id', new.work_id, 'kind', new.kind, 'role', new.role, 'bytes', new.bytes,
      'sha256', new.sha256));
  else
    perform private.audit('media.deleted', 'media', old.id, jsonb_build_object(
      'work_id', old.work_id, 'kind', old.kind, 'role', old.role, 'sha256', old.sha256));
  end if;
  return null;
end;
$$;

-- AM3 (F1): migration 9's chapter audit, now also recording a new published manga edition.
create or replace function private.audit_work_sections()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.audit('section.created', 'work_sections', new.id,
      jsonb_build_object('work_id', new.work_id, 'slug', new.slug));
  elsif tg_op = 'DELETE' then
    perform private.audit('section.purged', 'work_sections', old.id,
      jsonb_build_object('work_id', old.work_id, 'slug', old.slug));
  else
    if new.status is distinct from old.status then
      perform private.audit('section.status', 'work_sections', new.id,
        jsonb_build_object('work_id', new.work_id, 'from', old.status, 'to', new.status));
    elsif new.published_doc is distinct from old.published_doc
       or new.published_manga_doc is distinct from old.published_manga_doc then
      perform private.audit('section.republished', 'work_sections', new.id,
        jsonb_build_object('work_id', new.work_id));
    end if;
    if new.deleted_at is distinct from old.deleted_at then
      perform private.audit(
        case when new.deleted_at is null then 'section.restored' else 'section.deleted' end,
        'work_sections', new.id, jsonb_build_object('work_id', new.work_id));
    end if;
  end if;
  return null;
end;
$$;

-- AM8 (F10): any change to the order of pages that stay in a draft is audited, whichever
-- function or write made it, except a single page move, which has its own entry.
create function private.audit_manga_page_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text[];
  v_new text[];
  v_work_id uuid;
begin
  if coalesce(current_setting('literary.manga_page_move', true), '') = 'on' then
    return null;
  end if;
  select array_agg(e.page ->> 'id' order by e.ord) into v_old
  from jsonb_array_elements(coalesce(old.manga_doc -> 'pages', '[]'::jsonb))
       with ordinality e(page, ord)
  where coalesce(new.manga_doc -> 'pages', '[]'::jsonb) @> jsonb_build_array(
          jsonb_build_object('id', e.page ->> 'id'));
  select array_agg(e.page ->> 'id' order by e.ord) into v_new
  from jsonb_array_elements(coalesce(new.manga_doc -> 'pages', '[]'::jsonb))
       with ordinality e(page, ord)
  where coalesce(old.manga_doc -> 'pages', '[]'::jsonb) @> jsonb_build_array(
          jsonb_build_object('id', e.page ->> 'id'));
  if v_old is distinct from v_new then
    select s.work_id into v_work_id from public.work_sections s where s.id = new.section_id;
    perform private.audit('manga.pages_reordered', 'work_sections', new.section_id,
      jsonb_build_object('work_id', v_work_id, 'version', new.version));
  end if;
  return null;
end;
$$;

revoke all on function private.audit_work_parts(), private.audit_media(),
  private.audit_manga_page_order()
  from public, anon, authenticated;
create trigger work_parts_audit after insert or update or delete on public.work_parts
  for each row execute function private.audit_work_parts();
create trigger media_audit after insert or delete on public.media
  for each row execute function private.audit_media();
create trigger work_section_drafts_page_order_audit after update of manga_doc
  on public.work_section_drafts
  for each row execute function private.audit_manga_page_order();
