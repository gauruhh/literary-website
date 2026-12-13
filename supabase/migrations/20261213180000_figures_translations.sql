-- Migration 16: FR-07 figures (image with caption) and FR-19 translation links.
-- Plans: docs/plans/fr-07-image-with-caption.md, docs/plans/fr-19-translation-links.md,
-- docs/plans/migration-16-scope.md (owner decisions F1–F4 and T1–T4, 2026-12-13).
--   A. Figures: each published snapshot records the image originals its figures use
--      (published_media_ids); publishing refuses a figure whose image is not an image original
--      of the work (or a shared image), or whose alternative text is missing (F1: a figure is
--      either informative, with alt text, or explicitly decorative, with empty alt text).
--   B. Figure images become servable exactly while the work (or chapter) is readable, through
--      private.is_media_public, which every media and Storage read already calls. Originals are
--      never served.
--   C. Translation links (T1, T2): one original and its translations, in the existing
--      works.translation_group column, set only by two audited administrator functions.
--      Purging a work clears its links; Trash keeps them.
-- No existing row's content changes: the new columns start empty, and translation_group is
-- NULL on every existing work. No new table, no new grant to anon, no extension.

-- ── A. Figures ───────────────────────────────────────────────────────────────────────────
alter table public.works add column published_media_ids uuid[] not null default '{}';
alter table public.work_sections add column published_media_ids uuid[] not null default '{}';
create index works_published_media_ids_idx on public.works using gin (published_media_ids);
create index work_sections_published_media_ids_idx on public.work_sections
  using gin (published_media_ids);
comment on column public.works.published_media_ids is
  'FR-07: image originals used by figures in published_doc (set by publish_work only).';
comment on column public.work_sections.published_media_ids is
  'FR-07: image originals used by figures in published_doc (set by publish_section only).';

-- The publishing columns are written only by the controlled functions (migration 11): the API
-- roles hold no column privileges on these tables, so the new columns are not writable either.
-- Asserted by pgTAP 140.

-- Checks every figure of a document for publication and returns the image originals they use.
-- Figures are found anywhere in the document (the application allows them only at the top
-- level; the database does not rely on that). Messages name the figure's position only,
-- never text.
create function private.figure_media_ids(p_doc jsonb, p_work_id uuid)
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_figure jsonb;
  v_position integer := 0;
  v_id text;
  v_alt text;
  v_decorative boolean;
  v_ids uuid[] := '{}'::uuid[];
begin
  for v_figure in
    select f from jsonb_path_query(coalesce(p_doc, '{}'::jsonb), 'strict $.** ? (@.type == "figure")') f
  loop
    v_position := v_position + 1;
    v_id := v_figure #>> '{attrs,mediaId}';
    if v_id is null
       or v_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Image % has no image chosen.', v_position using errcode = '22023';
    end if;
    if not private.media_usable_by(v_id::uuid, p_work_id, 'image') then
      raise exception 'Image % is not an image of this work.', v_position using errcode = '22023';
    end if;
    v_alt := coalesce(v_figure #>> '{attrs,alt}', '');
    v_decorative := coalesce((v_figure #>> '{attrs,decorative}')::boolean, false);
    if v_decorative and v_alt <> '' then
      raise exception 'Image % is marked decorative, so its alternative text must be empty.',
        v_position using errcode = '22023';
    end if;
    if not v_decorative and btrim(v_alt) = '' then
      raise exception 'Image % needs alternative text, or must be marked decorative.',
        v_position using errcode = '22023';
    end if;
    if not v_ids @> array[v_id::uuid] then
      v_ids := v_ids || v_id::uuid;
    end if;
  end loop;
  return v_ids;
end;
$$;
revoke all on function private.figure_media_ids(jsonb, uuid) from public, anon, authenticated;
grant execute on function private.figure_media_ids(jsonb, uuid) to authenticated, service_role;

-- publish_work_apply: the migration 8 body (moved to private by migration 11), plus figures.
create or replace function private.publish_work_apply(p_work_id uuid, p_expected_version integer)
returns public.works
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_draft public.work_drafts;
  v_work public.works;
  v_media uuid[];
begin
  perform private.require_admin_aal2();

  select * into v_work from public.works where id = p_work_id and deleted_at is null for update;
  if not found then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  select * into v_draft from public.work_drafts where work_id = p_work_id for update;
  if not found then
    raise exception 'Work has no draft to publish.' using errcode = 'P0002';
  end if;
  if v_draft.version is distinct from p_expected_version then
    raise exception 'The draft changed since it was previewed.' using errcode = 'PT409';
  end if;
  -- Every figure is checked first, so an empty or invalid image reference is refused with its
  -- own message and never counts as content. A valid image alone is a complete work (owner,
  -- 2026-12-14): only a document with no text, no image and no chapter is refused.
  v_media := private.figure_media_ids(v_draft.doc, p_work_id);
  if private.doc_is_blank(v_draft.doc) and cardinality(v_media) = 0 and not exists (
    select 1 from public.work_sections s where s.work_id = p_work_id and s.deleted_at is null
  ) then
    raise exception 'There is no text to publish.' using errcode = '22023';
  end if;

  update public.works set
    title = v_draft.title,
    subtitle = v_draft.subtitle,
    excerpt = v_draft.excerpt,
    published_doc = v_draft.doc,
    published_version = v_draft.version,
    published_media_ids = v_media,
    search_tsv = private.search_tsv(v_work.lang, v_draft.title, v_draft.excerpt,
                                    private.doc_text(v_draft.doc)),
    status = 'published',
    scheduled_for = null,
    published_at = coalesce(published_at, now())
  where id = p_work_id
  returning * into v_work;

  insert into public.work_revisions (work_id, title, doc, reason)
  values (p_work_id, v_draft.title, v_draft.doc, 'publish');

  return v_work;
end;
$$;

-- publish_section_apply: the migration 10b body, plus figures for text chapters.
create or replace function private.publish_section_apply(p_section_id uuid, p_expected_version integer)
returns public.work_sections
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_draft public.work_section_drafts;
  v_section public.work_sections;
  v_kind public.work_kind;
  v_media uuid[];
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
  -- As for a work: figures are checked first; a valid image alone is a complete chapter.
  v_media := private.figure_media_ids(v_draft.doc, v_section.work_id);
  if private.doc_is_blank(v_draft.doc) and cardinality(v_media) = 0 then
    raise exception 'There is no text to publish.' using errcode = '22023';
  end if;

  update public.work_sections set
    title = v_draft.title,
    published_doc = v_draft.doc,
    published_media_ids = v_media,
    status = 'published',
    published_at = coalesce(published_at, now())
  where id = p_section_id
  returning * into v_section;

  insert into public.work_revisions (work_id, section_id, title, doc, reason)
  values (v_section.work_id, p_section_id, v_draft.title, v_draft.doc, 'publish');

  return v_section;
end;
$$;

-- ── B. Servable media: the migration 14 rules, plus published figures ──────────────────
-- A figure's derived files are servable while its work is readable (a protected work needs a
-- current grant) or its chapter is public. Unpublishing, Trash, a key change or a revoked
-- grant ends that on the next request. Originals are never servable (role <> 'original').
create or replace function private.is_media_public(p_media_id uuid)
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
      select 1 from m join public.works w on w.cover_media_id = m.root
      where private.is_work_public(w.id))
    or exists (
      select 1 from m join public.works w on w.pdf_media_id = m.root
      where private.can_read_work(w.id))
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
      where private.is_section_public(s.id))
    or exists (
      select 1 from m join public.works w on w.published_media_ids @> array[m.root]
      where private.can_read_work(w.id))
    or exists (
      select 1 from m join public.work_sections s on s.published_media_ids @> array[m.root]
      where private.is_section_public(s.id));
$$;

-- The served copies of a work's (or one chapter's) published figures, for the reading page:
-- readers cannot read media.original_id, so this returns, per figure image, the derived
-- copies the caller may load (exactly the rows is_media_public allows: nothing for a draft,
-- an unpublished or trashed work, or a protected work without a current grant).
create function private.work_figure_media(p_work_id uuid, p_section_id uuid default null)
returns table (original_id uuid, id uuid, width integer, height integer)
language sql
stable
security definer
set search_path = ''
as $$
  select m.original_id, m.id, m.width, m.height
  from public.media m
  where m.role = 'variant'
    and m.kind = 'image'
    and m.original_id = any (
      case when p_section_id is null
        then (select w.published_media_ids from public.works w where w.id = p_work_id)
        else (select s.published_media_ids from public.work_sections s
              where s.id = p_section_id and s.work_id = p_work_id)
      end)
    and private.is_media_public(m.id)
  order by m.original_id, m.width nulls last, m.id;
$$;
revoke all on function private.work_figure_media(uuid, uuid) from public, anon, authenticated;
grant execute on function private.work_figure_media(uuid, uuid) to anon, authenticated, service_role;

create function public.work_figure_media(p_work_id uuid, p_section_id uuid default null)
returns table (original_id uuid, id uuid, width integer, height integer)
language sql
stable
security invoker
set search_path = ''
as $$ select * from private.work_figure_media(p_work_id, p_section_id); $$;
revoke all on function public.work_figure_media(uuid, uuid) from public, anon, authenticated;
grant execute on function public.work_figure_media(uuid, uuid) to anon, authenticated, service_role;
comment on function public.work_figure_media(uuid, uuid) is
  'FR-07: derived copies of the published figures of a work or chapter that the caller may load.';

-- ── C. Translation links (FR-19) ────────────────────────────────────────────────────────
-- The original's translation_group is its own id; each translation's is the original's id.
-- Rules: no self-link; one level (an original is not a translation, a translation has no
-- translations); each content language at most once per group; neither work in Trash when
-- the link is made (T2: existing links survive Trash); drafts may be linked. Both rows are
-- locked in id order, so two windows linking at once cannot break the rules.
create function private.link_translation_apply(p_original uuid, p_translation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_original public.works;
  v_translation public.works;
begin
  perform private.require_admin_aal2();
  if p_original is null or p_translation is null then
    raise exception 'Choose both works.' using errcode = '22023';
  end if;
  if p_original = p_translation then
    raise exception 'A work cannot be a translation of itself.' using errcode = '22023';
  end if;

  perform 1 from public.works where id in (p_original, p_translation) order by id for update;
  select * into v_original from public.works where id = p_original;
  select * into v_translation from public.works where id = p_translation;
  if v_original.id is null or v_translation.id is null then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  if v_original.deleted_at is not null or v_translation.deleted_at is not null then
    raise exception 'Restore the work from Trash before linking it.' using errcode = '22023';
  end if;
  if v_original.translation_group is not null and v_original.translation_group <> v_original.id then
    raise exception 'That work is itself a translation; link to its original instead.'
      using errcode = '22023';
  end if;
  if v_translation.translation_group is not null then
    if v_translation.translation_group = v_original.id then
      raise exception 'These works are already linked.' using errcode = '23505';
    end if;
    raise exception 'This work is already linked to other works; remove that link first.'
      using errcode = '22023';
  end if;
  if v_translation.lang = v_original.lang or exists (
    select 1 from public.works w
    where w.translation_group = v_original.id and w.lang = v_translation.lang
  ) then
    raise exception 'The original or one of its translations is already in this language.'
      using errcode = '22023';
  end if;

  update public.works set translation_group = v_original.id where id = v_original.id;
  update public.works set translation_group = v_original.id where id = v_translation.id;
  perform private.audit('work.translation_linked', 'works', v_translation.id,
                        jsonb_build_object('original_id', v_original.id));
end;
$$;

-- Removes one translation from its group. An original is unlinked by removing its
-- translations (each explicitly); when the last one goes, the original is unlinked too.
create function private.unlink_translation_apply(p_work uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_work public.works;
  v_original uuid;
begin
  perform private.require_admin_aal2();
  select * into v_work from public.works where id = p_work;
  if v_work.id is null then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  if v_work.translation_group is null then
    raise exception 'This work is not linked to a translation.' using errcode = '22023';
  end if;
  v_original := v_work.translation_group;
  perform 1 from public.works where id in (v_original, p_work) order by id for update;
  select * into v_work from public.works where id = p_work;
  if v_work.translation_group is distinct from v_original then
    raise exception 'The link changed meanwhile; reload and try again.' using errcode = 'PT409';
  end if;
  if v_work.id = v_original then
    if exists (select 1 from public.works where translation_group = v_original and id <> v_original) then
      raise exception 'This is the original: remove the link from each translation instead.'
        using errcode = '22023';
    end if;
    update public.works set translation_group = null where id = v_original;
    return;
  end if;

  update public.works set translation_group = null where id = p_work;
  if not exists (select 1 from public.works where translation_group = v_original and id <> v_original) then
    update public.works set translation_group = null where id = v_original;
  end if;
  perform private.audit('work.translation_unlinked', 'works', p_work,
                        jsonb_build_object('original_id', v_original));
end;
$$;

revoke all on function private.link_translation_apply(uuid, uuid),
  private.unlink_translation_apply(uuid) from public, anon, authenticated;
grant execute on function private.link_translation_apply(uuid, uuid),
  private.unlink_translation_apply(uuid) to authenticated, service_role;

create function public.link_translation(p_original uuid, p_translation uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  perform private.link_translation_apply(p_original, p_translation);
end;
$$;

create function public.unlink_translation(p_work uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  perform private.unlink_translation_apply(p_work);
end;
$$;

revoke all on function public.link_translation(uuid, uuid), public.unlink_translation(uuid)
  from public, anon, authenticated;
grant execute on function public.link_translation(uuid, uuid), public.unlink_translation(uuid)
  to authenticated, service_role;
comment on function public.link_translation(uuid, uuid) is
  'FR-19: links a translation to its original (aal2 administrator; audited; ids only).';
comment on function public.unlink_translation(uuid) is
  'FR-19: removes one translation link (aal2 administrator; audited; ids only).';

-- Permanent deletion of a work clears the links that pointed to it: purging an original
-- unlinks its translations; purging the last translation unlinks the original. No other
-- change is made to any other work.
create function private.clear_translation_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.translation_group is null then
    return old;
  end if;
  if old.translation_group = old.id then
    update public.works set translation_group = null where translation_group = old.id;
  elsif not exists (
    select 1 from public.works
    where translation_group = old.translation_group and id not in (old.id, old.translation_group)
  ) then
    update public.works set translation_group = null where id = old.translation_group;
  end if;
  return old;
end;
$$;
revoke all on function private.clear_translation_links() from public, anon, authenticated;
create trigger works_clear_translation_links after delete on public.works
  for each row execute function private.clear_translation_links();
