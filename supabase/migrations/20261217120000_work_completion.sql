-- Migration 18 · Phase 7 P7-5 Batch A, D5: whether a chaptered work is ongoing or complete
-- (feature proposal docs/plans/phase-7-feature-proposals.md section 4; owner decisions Q5, Q7,
-- Q8 and the P7-5 authorisation, 2026-12-17). Prepared for the owner's review; applied only by
-- the owner, after a pre-migration Backup, and AFTER migration 17 (this file redefines the
-- settings audit function that migration 17 extended, keeping its featured_rank entry).
--
--   A. works.completion: null (not set, the default for every existing row), 'ongoing' or
--      'complete'; only stories, manga and illustrated works may have one. Never set
--      automatically (Q5).
--   B. private.set_work_completion_apply / public.set_work_completion: the one write path, for
--      the aal2 administrator only; refuses other kinds, works in Trash and unknown values.
--      'unset' clears the status. The column itself stays unwritable (M6-4: insert and update
--      on works are revoked from authenticated).
--   C. The settings audit trigger covers completion (identifiers and values only).
--   D. The catalogue function returns completion, for protected works too (Q7: a catalogue
--      field like the title; never their text or chapter information). Both functions are
--      dropped and recreated with the exact grants of migration 14.
-- No table, policy or grant for anon or readers is added or widened. No existing data changes.
--
-- Forward-only. Recovery: drop the two set_work_completion functions; recreate
-- catalogue_works from migration 14; restore audit_work_settings() and the works_settings_audit
-- trigger from migration 17; drop the column works.completion (its values are lost).

-- ── A. The column ────────────────────────────────────────────────────────────────────────
alter table public.works
  add column completion text
    constraint works_completion_value check (completion in ('ongoing', 'complete')),
  add constraint works_completion_kind
    check (completion is null or kind in ('story', 'manga', 'illustrated'));

comment on column public.works.completion is
  'D5: null (not set), ongoing or complete; stories, manga and illustrated works only. Set through public.set_work_completion.';

-- ── B. The write path ────────────────────────────────────────────────────────────────────
create function private.set_work_completion_apply(p_work_id uuid, p_state text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_work public.works;
begin
  perform private.require_admin_aal2();
  if p_state is null or p_state not in ('ongoing', 'complete', 'unset') then
    raise exception 'The status is ongoing, complete or unset.' using errcode = '22023';
  end if;
  select * into v_work from public.works where id = p_work_id for update;
  if not found or v_work.deleted_at is not null then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  if v_work.kind not in ('story', 'manga', 'illustrated') then
    raise exception 'Only stories, manga and illustrated works have a completion status.'
      using errcode = '22023';
  end if;
  update public.works
  set completion = case when p_state = 'unset' then null else p_state end
  where id = p_work_id;
  return v_work.slug;
end;
$$;

create function public.set_work_completion(p_work_id uuid, p_state text)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return private.set_work_completion_apply(p_work_id, p_state);
end;
$$;

revoke all on function private.set_work_completion_apply(uuid, text) from public, anon, authenticated;
grant execute on function private.set_work_completion_apply(uuid, text) to authenticated, service_role;
revoke all on function public.set_work_completion(uuid, text) from public, anon, authenticated;
grant execute on function public.set_work_completion(uuid, text) to authenticated, service_role;

comment on function public.set_work_completion(uuid, text) is
  'D5: a story, manga or illustrated work is ongoing, complete or unset (aal2, audited).';

-- ── C. Audit: completion joins the work settings (identifiers and values only) ───────────
create or replace function private.audit_work_settings()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb :=
    private.audit_change('cover_media_id', old.cover_media_id, new.cover_media_id)
    || private.audit_change('pdf_media_id', old.pdf_media_id, new.pdf_media_id)
    || private.audit_change('pdf_download_allowed', old.pdf_download_allowed, new.pdf_download_allowed)
    || private.audit_change('reading_direction', old.reading_direction, new.reading_direction)
    || private.audit_change('featured_rank', old.featured_rank, new.featured_rank)
    || private.audit_change('completion', old.completion, new.completion);
begin
  if v_meta <> '{}'::jsonb then
    perform private.audit('work.settings_changed', 'works', new.id, v_meta);
  end if;
  return null;
end;
$$;
revoke all on function private.audit_work_settings() from public, anon, authenticated;

drop trigger works_settings_audit on public.works;
create trigger works_settings_audit
  after update of cover_media_id, pdf_media_id, pdf_download_allowed, reading_direction,
    featured_rank, completion
  on public.works for each row execute function private.audit_work_settings();

-- ── D. The catalogue returns completion ──────────────────────────────────────────────────
-- A function's result columns cannot change in place: both are dropped and recreated, with
-- the body and grants of migration 14 unchanged apart from the new last column.
drop function public.catalogue_works(uuid[], text[]);
drop function private.catalogue_works(uuid[], text[]);

create function private.catalogue_works(p_ids uuid[], p_slugs text[])
returns table (
  id uuid,
  slug text,
  kind public.work_kind,
  lang public.content_lang,
  translation_group uuid,
  title text,
  subtitle text,
  excerpt text,
  published_at timestamptz,
  featured_rank smallint,
  access_level public.access_level,
  opening_doc jsonb,
  chapter_count integer,
  completion text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    w.id, w.slug, w.kind, w.lang, w.translation_group, w.title, w.subtitle, w.excerpt,
    w.published_at, w.featured_rank, w.access_level,
    case when w.access_level = 'public' then w.published_doc end,
    case when w.access_level = 'public' then (
      select count(*)::integer from public.work_sections s
      where s.work_id = w.id and s.status = 'published' and s.deleted_at is null
    ) end,
    w.completion
  from public.works w
  where w.status = 'published' and w.deleted_at is null and w.published_at <= now()
    and (p_ids is null or w.id = any (p_ids))
    and (p_slugs is null or w.slug = any (p_slugs))
  order by w.published_at desc, w.id;
$$;
revoke all on function private.catalogue_works(uuid[], text[]) from public, anon, authenticated;
grant execute on function private.catalogue_works(uuid[], text[]) to anon, authenticated, service_role;

create function public.catalogue_works(p_ids uuid[] default null, p_slugs text[] default null)
returns table (
  id uuid,
  slug text,
  kind public.work_kind,
  lang public.content_lang,
  translation_group uuid,
  title text,
  subtitle text,
  excerpt text,
  published_at timestamptz,
  featured_rank smallint,
  access_level public.access_level,
  opening_doc jsonb,
  chapter_count integer,
  completion text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.catalogue_works(p_ids, p_slugs);
$$;
revoke all on function public.catalogue_works(uuid[], text[]) from public, anon, authenticated;
grant execute on function public.catalogue_works(uuid[], text[]) to anon, authenticated, service_role;
comment on function public.catalogue_works(uuid[], text[]) is
  'C7: catalogue fields of every listed work (allow-list); no text for protected works. D5: completion.';
