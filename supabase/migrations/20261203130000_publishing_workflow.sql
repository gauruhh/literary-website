-- Phase 3 M4 · Publishing workflow: version-checked publishing, chapters, Trash, collections.
--
-- Every function here is SECURITY INVOKER (RLS applies too) and starts with
-- private.require_admin_aal2(). Each one is a single transaction, so a publication, a
-- reordering or a deletion either happens completely or not at all.
--
-- Error codes the application relies on:
--   42501  not an administrator with an aal2 session
--   P0002  not found (or in Trash, where the operation doesn't apply)
--   PT409  the draft changed since the author previewed it (PostgREST answers HTTP 409)
--   22023  invalid request (nothing to publish, wrong kind of work, bad direction, ...)
--   23505  duplicate web address or collection entry

-- ── Chapters can go to Trash too ────────────────────────────────────────────────────────
alter table public.work_sections add column deleted_at timestamptz;

-- A chapter in Trash is never public, whatever its status.
create or replace function private.is_section_public(p_section_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.work_sections s
    where s.id = p_section_id and s.status = 'published' and s.deleted_at is null
      and private.is_work_public(s.work_id)
  );
$$;

drop policy "work_sections: published, or admin" on public.work_sections;
create policy "work_sections: published, or admin"
  on public.work_sections for select to anon, authenticated
  using (
    (status = 'published' and deleted_at is null and private.is_work_public(work_id))
    or (select private.is_admin_aal2())
  );

-- ── Permanent deletion only from Trash ──────────────────────────────────────────────────
-- Even the administrator's direct API access can delete only what is already in Trash, and a
-- collection only once it is unpublished. Deleting a work removes its own drafts, chapters,
-- history, comments, reactions and collection entries (foreign keys); it never deletes media
-- (references are "on delete set null"/"restrict" from the media side), other works (also
-- not translations sharing its translation_group) or collections.
drop policy "works: admin deletes" on public.works;
create policy "works: admin deletes, only from Trash" on public.works
  for delete to authenticated
  using (deleted_at is not null and (select private.is_admin_aal2()));

drop policy "work_sections: admin deletes" on public.work_sections;
create policy "work_sections: admin deletes, only from Trash" on public.work_sections
  for delete to authenticated
  using (deleted_at is not null and (select private.is_admin_aal2()));

drop policy "collections: admin deletes" on public.collections;
create policy "collections: admin deletes, only unpublished" on public.collections
  for delete to authenticated
  using (status = 'draft' and (select private.is_admin_aal2()));

-- ── Helpers ─────────────────────────────────────────────────────────────────────────────
-- True when a document holds no text at all (only whitespace or nothing).
create function private.doc_is_blank(p_doc jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select private.doc_text(p_doc) ~ '^[[:space:]]*$';
$$;
revoke all on function private.doc_is_blank(jsonb) from public, anon, authenticated;
grant execute on function private.doc_is_blank(jsonb) to authenticated, service_role;

-- ── Creating a work (work + draft in one step) ──────────────────────────────────────────
create function public.create_work(
  p_kind public.work_kind,
  p_lang public.content_lang,
  p_slug text,
  p_title text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_admin_aal2();
  insert into public.works (kind, lang, slug) values (p_kind, p_lang, p_slug)
  returning id into v_id;
  insert into public.work_drafts (work_id, title) values (v_id, p_title);
  return v_id;
end;
$$;

-- ── Publishing a work ───────────────────────────────────────────────────────────────────
-- Replaces publish_work(uuid): the caller names the draft version it previewed, so what is
-- published is exactly what the author saw. A newer draft is refused (PT409), not published.
drop function public.publish_work(uuid);

create function public.publish_work(p_work_id uuid, p_expected_version integer)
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
  if v_draft.version is distinct from p_expected_version then
    raise exception 'The draft changed since it was previewed.' using errcode = 'PT409';
  end if;
  if private.doc_is_blank(v_draft.doc) and not exists (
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

-- unpublish_work(uuid) from migration 6 is unchanged: it hides the work and keeps the
-- published snapshot.

-- ── Chapters (stories and essays) ───────────────────────────────────────────────────────
-- New chapters go to the end. The work row is locked so two simultaneous additions can't
-- take the same position.
create function public.create_section(p_work_id uuid, p_title text, p_slug text)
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
  if v_work.kind not in ('story', 'essay') then
    raise exception 'Only stories and essays have chapters.' using errcode = '22023';
  end if;

  insert into public.work_sections (work_id, position, slug, status)
  values (
    p_work_id,
    coalesce((select max(s.position) from public.work_sections s where s.work_id = p_work_id), 0) + 1,
    p_slug,
    'draft'
  )
  returning id into v_id;
  insert into public.work_section_drafts (section_id, title) values (v_id, p_title);
  return v_id;
end;
$$;

-- Same rules as save_work_draft (migration 8): version check, revisions kept for overwrite,
-- at most one autosave checkpoint per 10 minutes, newest 200 checkpoints kept.
create function public.save_section_draft(
  p_section_id uuid,
  p_expected_version integer,
  p_title text,
  p_doc jsonb,
  p_mode text
)
returns table (outcome text, new_version integer, saved_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_draft public.work_section_drafts;
  v_work_id uuid;
  v_checkpoint boolean;
begin
  perform private.require_admin_aal2();
  if p_mode is null or p_mode not in ('autosave', 'manual', 'overwrite') then
    raise exception 'Unknown save mode.' using errcode = '22023';
  end if;

  select s.work_id into v_work_id from public.work_sections s where s.id = p_section_id;
  select * into v_draft from public.work_section_drafts d
  where d.section_id = p_section_id for update;
  if v_work_id is null or v_draft.section_id is null then
    raise exception 'Chapter draft not found.' using errcode = 'P0002';
  end if;

  if v_draft.version is distinct from p_expected_version then
    return query select 'conflict'::text, v_draft.version, v_draft.updated_at;
    return;
  end if;

  if v_draft.title = p_title and v_draft.doc = p_doc then
    if p_mode = 'manual' and not exists (
      select 1 from public.work_revisions r
      where r.section_id = p_section_id and r.created_at >= v_draft.updated_at
        and r.title is not distinct from v_draft.title and r.doc = v_draft.doc
    ) then
      insert into public.work_revisions (work_id, section_id, title, doc, reason)
      values (v_work_id, p_section_id, v_draft.title, v_draft.doc, 'manual');
    end if;
    return query select 'saved'::text, v_draft.version, v_draft.updated_at;
    return;
  end if;

  if p_mode = 'overwrite' then
    insert into public.work_revisions (work_id, section_id, title, doc, reason)
    values (v_work_id, p_section_id, v_draft.title, v_draft.doc, 'replaced');
  end if;

  update public.work_section_drafts d
  set title = p_title, doc = p_doc, version = d.version + 1
  where d.section_id = p_section_id
  returning * into v_draft;

  v_checkpoint := p_mode in ('manual', 'overwrite') or not exists (
    select 1 from public.work_revisions r
    where r.section_id = p_section_id and r.created_at > now() - interval '10 minutes'
  );
  if v_checkpoint then
    insert into public.work_revisions (work_id, section_id, title, doc, reason)
    values (v_work_id, p_section_id, v_draft.title, v_draft.doc,
            case when p_mode = 'autosave' then 'autosave' else 'manual' end);

    delete from public.work_revisions r
    where r.section_id = p_section_id and r.reason = 'autosave'
      and r.id not in (
        select r2.id from public.work_revisions r2
        where r2.section_id = p_section_id and r2.reason = 'autosave'
        order by r2.created_at desc, r2.id desc
        limit 200
      );
  end if;

  return query select 'saved'::text, v_draft.version, v_draft.updated_at;
end;
$$;

create function public.restore_section_revision(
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

-- Replaces publish_section(uuid), with the same version check as publish_work. A chapter of
-- an unpublished work may be marked published; it stays invisible until the work itself is
-- published (private.is_section_public).
drop function public.publish_section(uuid);

create function public.publish_section(p_section_id uuid, p_expected_version integer)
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

create function public.unpublish_section(p_section_id uuid)
returns public.work_sections
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_section public.work_sections;
begin
  perform private.require_admin_aal2();
  update public.work_sections set status = 'draft'
  where id = p_section_id
  returning * into v_section;
  if not found then
    raise exception 'Chapter not found.' using errcode = 'P0002';
  end if;
  return v_section;
end;
$$;

-- Swaps a chapter with its neighbour (p_direction -1 = earlier, 1 = later), skipping chapters
-- in Trash. Returns false when it is already first/last. All chapters of the work are locked,
-- so the order can't be broken by two moves at once.
create function public.move_section(p_section_id uuid, p_direction integer)
returns boolean
language plpgsql
security invoker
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

  -- work_sections_position_key is deferrable, initially deferred: the swap is checked at commit.
  update public.work_sections set position = v_other.position where id = v_section.id;
  update public.work_sections set position = v_section.position where id = v_other.id;
  return true;
end;
$$;

-- ── Trash ───────────────────────────────────────────────────────────────────────────────
-- Moving to Trash also unpublishes (the published snapshot is kept), so restoring never
-- republishes anything by surprise.
create function public.trash_work(p_work_id uuid)
returns public.works
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_work public.works;
begin
  perform private.require_admin_aal2();
  update public.works set deleted_at = now(), status = 'draft', scheduled_for = null
  where id = p_work_id and deleted_at is null
  returning * into v_work;
  if not found then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  return v_work;
end;
$$;

create function public.restore_work(p_work_id uuid)
returns public.works
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_work public.works;
begin
  perform private.require_admin_aal2();
  update public.works set deleted_at = null
  where id = p_work_id and deleted_at is not null
  returning * into v_work;
  if not found then
    raise exception 'Work not found in Trash.' using errcode = 'P0002';
  end if;
  return v_work;
end;
$$;

-- Permanent deletion: only from Trash, and only when the caller repeats the work's web
-- address. Deletes exactly one work (and what belongs only to it); returns its id.
create function public.purge_work(p_work_id uuid, p_confirm_slug text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_admin_aal2();
  delete from public.works
  where id = p_work_id and deleted_at is not null and slug = p_confirm_slug
  returning id into v_id;
  if v_id is null then
    raise exception 'Work not found in Trash, or the web address does not match.'
      using errcode = 'P0002';
  end if;
  return v_id;
end;
$$;

create function public.trash_section(p_section_id uuid)
returns public.work_sections
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_section public.work_sections;
begin
  perform private.require_admin_aal2();
  update public.work_sections set deleted_at = now(), status = 'draft'
  where id = p_section_id and deleted_at is null
  returning * into v_section;
  if not found then
    raise exception 'Chapter not found.' using errcode = 'P0002';
  end if;
  return v_section;
end;
$$;

-- A restored chapter goes back to the end of the work.
create function public.restore_section(p_section_id uuid)
returns public.work_sections
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_section public.work_sections;
begin
  perform private.require_admin_aal2();
  select * into v_section from public.work_sections
  where id = p_section_id and deleted_at is not null;
  if not found then
    raise exception 'Chapter not found in Trash.' using errcode = 'P0002';
  end if;
  perform 1 from public.works where id = v_section.work_id for update;
  update public.work_sections set
    deleted_at = null,
    position = (select max(s.position) from public.work_sections s
                where s.work_id = v_section.work_id) + 1
  where id = p_section_id
  returning * into v_section;
  return v_section;
end;
$$;

create function public.purge_section(p_section_id uuid, p_confirm_slug text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_admin_aal2();
  delete from public.work_sections
  where id = p_section_id and deleted_at is not null and slug = p_confirm_slug
  returning id into v_id;
  if v_id is null then
    raise exception 'Chapter not found in Trash, or the web address does not match.'
      using errcode = 'P0002';
  end if;
  return v_id;
end;
$$;

-- ── Collections and series ──────────────────────────────────────────────────────────────
create function public.publish_collection(p_collection_id uuid)
returns public.collections
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_collection public.collections;
begin
  perform private.require_admin_aal2();
  update public.collections
  set status = 'published', published_at = coalesce(published_at, now())
  where id = p_collection_id
  returning * into v_collection;
  if not found then
    raise exception 'Collection not found.' using errcode = 'P0002';
  end if;
  return v_collection;
end;
$$;

create function public.unpublish_collection(p_collection_id uuid)
returns public.collections
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_collection public.collections;
begin
  perform private.require_admin_aal2();
  update public.collections set status = 'draft'
  where id = p_collection_id
  returning * into v_collection;
  if not found then
    raise exception 'Collection not found.' using errcode = 'P0002';
  end if;
  return v_collection;
end;
$$;

-- Entries are kept in position order; adding and removing keep the numbers 1..n (purging a
-- work can leave a gap, which moving skips). Each function locks the collection row first,
-- so concurrent changes to the same collection run one after the other.
create function public.add_collection_item(p_collection_id uuid, p_work_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_position integer;
begin
  perform private.require_admin_aal2();
  perform 1 from public.collections where id = p_collection_id for update;
  if not found then
    raise exception 'Collection not found.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.works where id = p_work_id and deleted_at is null) then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  v_position := coalesce((select max(i.position) from public.collection_items i
                          where i.collection_id = p_collection_id), 0) + 1;
  insert into public.collection_items (collection_id, work_id, position)
  values (p_collection_id, p_work_id, v_position);
  return v_position;
end;
$$;

create function public.remove_collection_item(p_collection_id uuid, p_work_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_position integer;
begin
  perform private.require_admin_aal2();
  perform 1 from public.collections where id = p_collection_id for update;
  delete from public.collection_items
  where collection_id = p_collection_id and work_id = p_work_id
  returning position into v_position;
  if v_position is null then
    raise exception 'Entry not found.' using errcode = 'P0002';
  end if;
  update public.collection_items set position = position - 1
  where collection_id = p_collection_id and position > v_position;
end;
$$;

create function public.move_collection_item(
  p_collection_id uuid,
  p_work_id uuid,
  p_direction integer
)
returns boolean
language plpgsql
security invoker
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
  -- The nearest neighbour, not position ± 1: purging a work leaves a gap in its collections.
  select * into v_other from public.collection_items i
  where i.collection_id = p_collection_id
    and case when p_direction < 0 then i.position < v_item.position
             else i.position > v_item.position end
  order by case when p_direction < 0 then -i.position else i.position end
  limit 1;
  if not found then
    return false;
  end if;

  -- collection_items_position_key is deferrable, initially deferred.
  update public.collection_items set position = v_other.position
  where collection_id = p_collection_id and work_id = v_item.work_id;
  update public.collection_items set position = v_item.position
  where collection_id = p_collection_id and work_id = v_other.work_id;
  return true;
end;
$$;

-- ── Privileges ──────────────────────────────────────────────────────────────────────────
revoke all on function
  public.create_work(public.work_kind, public.content_lang, text, text),
  public.publish_work(uuid, integer),
  public.create_section(uuid, text, text),
  public.save_section_draft(uuid, integer, text, jsonb, text),
  public.restore_section_revision(uuid, uuid, integer),
  public.publish_section(uuid, integer),
  public.unpublish_section(uuid),
  public.move_section(uuid, integer),
  public.trash_work(uuid),
  public.restore_work(uuid),
  public.purge_work(uuid, text),
  public.trash_section(uuid),
  public.restore_section(uuid),
  public.purge_section(uuid, text),
  public.publish_collection(uuid),
  public.unpublish_collection(uuid),
  public.add_collection_item(uuid, uuid),
  public.remove_collection_item(uuid, uuid),
  public.move_collection_item(uuid, uuid, integer)
from public, anon, authenticated;

grant execute on function
  public.create_work(public.work_kind, public.content_lang, text, text),
  public.publish_work(uuid, integer),
  public.create_section(uuid, text, text),
  public.save_section_draft(uuid, integer, text, jsonb, text),
  public.restore_section_revision(uuid, uuid, integer),
  public.publish_section(uuid, integer),
  public.unpublish_section(uuid),
  public.move_section(uuid, integer),
  public.trash_work(uuid),
  public.restore_work(uuid),
  public.purge_work(uuid, text),
  public.trash_section(uuid),
  public.restore_section(uuid),
  public.purge_section(uuid, text),
  public.publish_collection(uuid),
  public.unpublish_collection(uuid),
  public.add_collection_item(uuid, uuid),
  public.remove_collection_item(uuid, uuid),
  public.move_collection_item(uuid, uuid, integer)
to authenticated;

-- ── Audit: chapters, collections and collection entries ─────────────────────────────────
create function private.audit_work_sections()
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
    elsif new.published_doc is distinct from old.published_doc then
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

create function private.audit_collections()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.audit('collection.created', 'collections', new.id,
      jsonb_build_object('slug', new.slug, 'kind', new.kind));
  elsif tg_op = 'DELETE' then
    perform private.audit('collection.deleted', 'collections', old.id,
      jsonb_build_object('slug', old.slug));
  elsif new.status is distinct from old.status then
    perform private.audit('collection.status', 'collections', new.id,
      jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return null;
end;
$$;

-- Entries added or removed (not every renumbering, which would only repeat the move).
create function private.audit_collection_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.audit('collection.item_added', 'collections', new.collection_id,
      jsonb_build_object('work_id', new.work_id));
  else
    perform private.audit('collection.item_removed', 'collections', old.collection_id,
      jsonb_build_object('work_id', old.work_id));
  end if;
  return null;
end;
$$;

revoke all on function private.audit_work_sections(), private.audit_collections(),
  private.audit_collection_items() from public, anon, authenticated;

create trigger work_sections_audit after insert or update or delete on public.work_sections
  for each row execute function private.audit_work_sections();
create trigger collections_audit after insert or update or delete on public.collections
  for each row execute function private.audit_collections();
create trigger collection_items_audit after insert or delete on public.collection_items
  for each row execute function private.audit_collection_items();
