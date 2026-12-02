-- Phase 2 · 6/7 · Publishing: copy a draft into the published snapshot, atomically.
-- SECURITY INVOKER: these run with the caller's rights, so RLS applies as well as the
-- explicit administrator + MFA check.

-- Plain text of a ProseMirror document: every "text" member, in document order.
create function private.doc_text(p_doc jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(string_agg(t.value #>> '{}', ' '), '')
  from jsonb_path_query(coalesce(p_doc, '{}'::jsonb), 'strict $.**.text') as t(value);
$$;

-- Nepali and English stemming; both for mixed-language works.
create function private.search_tsv(
  p_lang public.content_lang, p_title text, p_excerpt text, p_body text
)
returns tsvector
language sql
immutable
set search_path = ''
as $$
  select
    case when p_lang in ('ne', 'mixed') then
      setweight(to_tsvector('pg_catalog.nepali'::regconfig, coalesce(p_title, '')), 'A')
      || setweight(to_tsvector('pg_catalog.nepali'::regconfig, coalesce(p_excerpt, '')), 'B')
      || to_tsvector('pg_catalog.nepali'::regconfig, coalesce(p_body, ''))
    else ''::tsvector end
    ||
    case when p_lang in ('en', 'mixed') then
      setweight(to_tsvector('pg_catalog.english'::regconfig, coalesce(p_title, '')), 'A')
      || setweight(to_tsvector('pg_catalog.english'::regconfig, coalesce(p_excerpt, '')), 'B')
      || to_tsvector('pg_catalog.english'::regconfig, coalesce(p_body, ''))
    else ''::tsvector end;
$$;

revoke all on function private.doc_text(jsonb),
  private.search_tsv(public.content_lang, text, text, text) from public, anon, authenticated;
grant execute on function private.doc_text(jsonb),
  private.search_tsv(public.content_lang, text, text, text) to authenticated, service_role;

create function private.require_admin_aal2()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not coalesce(private.is_admin_aal2(), false) then
    raise exception 'Administrator with a multi-factor session (aal2) required.'
      using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.require_admin_aal2() from public, anon, authenticated;
grant execute on function private.require_admin_aal2() to authenticated, service_role;

-- ── Works ───────────────────────────────────────────────────────────────────────────────
create function public.publish_work(p_work_id uuid)
returns public.works
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_draft public.work_drafts;
  v_work public.works;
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

  update public.works set
    title = v_draft.title,
    subtitle = v_draft.subtitle,
    excerpt = v_draft.excerpt,
    published_doc = v_draft.doc,
    published_version = v_draft.version,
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

-- Hides the work again. The last published snapshot is kept so it can be republished.
create function public.unpublish_work(p_work_id uuid)
returns public.works
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_work public.works;
begin
  perform private.require_admin_aal2();
  update public.works set status = 'draft', scheduled_for = null
  where id = p_work_id
  returning * into v_work;
  if not found then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  return v_work;
end;
$$;

-- ── Sections ────────────────────────────────────────────────────────────────────────────
create function public.publish_section(p_section_id uuid)
returns public.work_sections
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_draft public.work_section_drafts;
  v_section public.work_sections;
begin
  perform private.require_admin_aal2();

  select * into v_draft from public.work_section_drafts where section_id = p_section_id for update;
  if not found then
    raise exception 'Section has no draft to publish.' using errcode = 'P0002';
  end if;

  update public.work_sections set
    title = v_draft.title,
    published_doc = v_draft.doc,
    status = 'published',
    published_at = coalesce(published_at, now())
  where id = p_section_id
  returning * into v_section;
  if not found then
    raise exception 'Section not found.' using errcode = 'P0002';
  end if;

  insert into public.work_revisions (work_id, section_id, title, doc, reason)
  values (v_section.work_id, p_section_id, v_draft.title, v_draft.doc, 'publish');

  return v_section;
end;
$$;

revoke all on function public.publish_work(uuid), public.unpublish_work(uuid),
  public.publish_section(uuid) from public, anon, authenticated;
grant execute on function public.publish_work(uuid), public.unpublish_work(uuid),
  public.publish_section(uuid) to authenticated;
