-- Phase 3 M6, migration 11: hardening (docs/plans/phase-3-m6-hardening-proposal.md, approved
-- 2026-12-07 with decisions M6-1 to M6-4).
--   A. OI-33 Tier 2: publishing, position, status, trash and revision columns are written only
--      by controlled functions; direct Data API writes are refused by column privileges.
--   B. OI-36: move_part, one transaction, audited.
--   C. Audit of cover, PDF, reading-direction and chapter part/cover changes (ids only).
--   D. Per-work reading direction.
--   E. OI-34 N4: the unused media-public bucket becomes private.
-- No literary content is read or changed; the only data change is reading_direction = 'ltr'
-- on existing works (the column default).

-- ── 0. Precondition for E: media-public must still be empty ──────────────────────────────
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'media-public') then
    raise exception 'Migration 11 needs the media-public bucket to be empty.' using errcode = '55000';
  end if;
end;
$$;

-- ── 1. Controlled functions become SECURITY DEFINER helpers in `private` ─────────────────
-- The approved move-helper pattern (migration 10, section 8), applied without rewriting any
-- function body: each function that writes a column revoked in section 2 moves to `private`
-- unchanged (every one already starts with private.require_admin_aal2() and pins
-- search_path = ''), becomes SECURITY DEFINER, and is replaced in `public` by an invoker
-- wrapper with the identical signature that re-checks aal2 and delegates. `private` is not
-- exposed by the Data API, so the helpers are reachable only through the wrappers.

alter function public.create_work(public.work_kind, public.content_lang, text, text) set schema private;
alter function private.create_work(public.work_kind, public.content_lang, text, text) rename to create_work_apply;
alter function public.publish_work(uuid, integer) set schema private;
alter function private.publish_work(uuid, integer) rename to publish_work_apply;
alter function public.unpublish_work(uuid) set schema private;
alter function private.unpublish_work(uuid) rename to unpublish_work_apply;
alter function public.trash_work(uuid) set schema private;
alter function private.trash_work(uuid) rename to trash_work_apply;
alter function public.restore_work(uuid) set schema private;
alter function private.restore_work(uuid) rename to restore_work_apply;
alter function public.create_section(uuid, text, text) set schema private;
alter function private.create_section(uuid, text, text) rename to create_section_apply;
alter function public.publish_section(uuid, integer) set schema private;
alter function private.publish_section(uuid, integer) rename to publish_section_apply;
alter function public.unpublish_section(uuid) set schema private;
alter function private.unpublish_section(uuid) rename to unpublish_section_apply;
alter function public.trash_section(uuid) set schema private;
alter function private.trash_section(uuid) rename to trash_section_apply;
alter function public.restore_section(uuid) set schema private;
alter function private.restore_section(uuid) rename to restore_section_apply;
alter function public.restore_section_revision(uuid, uuid, integer) set schema private;
alter function private.restore_section_revision(uuid, uuid, integer) rename to restore_section_revision_apply;
alter function public.restore_work_revision(uuid, uuid, integer) set schema private;
alter function private.restore_work_revision(uuid, uuid, integer) rename to restore_work_revision_apply;
alter function public.save_manga_draft(uuid, integer, text, jsonb) set schema private;
alter function private.save_manga_draft(uuid, integer, text, jsonb) rename to save_manga_draft_apply;
alter function public.save_section_draft(uuid, integer, text, jsonb, text) set schema private;
alter function private.save_section_draft(uuid, integer, text, jsonb, text) rename to save_section_draft_apply;
alter function public.save_work_draft(uuid, integer, text, jsonb, text) set schema private;
alter function private.save_work_draft(uuid, integer, text, jsonb, text) rename to save_work_draft_apply;
alter function public.publish_collection(uuid) set schema private;
alter function private.publish_collection(uuid) rename to publish_collection_apply;
alter function public.unpublish_collection(uuid) set schema private;
alter function private.unpublish_collection(uuid) rename to unpublish_collection_apply;
alter function public.add_collection_item(uuid, uuid) set schema private;
alter function private.add_collection_item(uuid, uuid) rename to add_collection_item_apply;
alter function public.remove_collection_item(uuid, uuid) set schema private;
alter function private.remove_collection_item(uuid, uuid) rename to remove_collection_item_apply;

alter function private.create_work_apply(public.work_kind, public.content_lang, text, text) security definer;
alter function private.publish_work_apply(uuid, integer) security definer;
alter function private.unpublish_work_apply(uuid) security definer;
alter function private.trash_work_apply(uuid) security definer;
alter function private.restore_work_apply(uuid) security definer;
alter function private.create_section_apply(uuid, text, text) security definer;
alter function private.publish_section_apply(uuid, integer) security definer;
alter function private.unpublish_section_apply(uuid) security definer;
alter function private.trash_section_apply(uuid) security definer;
alter function private.restore_section_apply(uuid) security definer;
alter function private.restore_section_revision_apply(uuid, uuid, integer) security definer;
alter function private.restore_work_revision_apply(uuid, uuid, integer) security definer;
alter function private.save_manga_draft_apply(uuid, integer, text, jsonb) security definer;
alter function private.save_section_draft_apply(uuid, integer, text, jsonb, text) security definer;
alter function private.save_work_draft_apply(uuid, integer, text, jsonb, text) security definer;
alter function private.publish_collection_apply(uuid) security definer;
alter function private.unpublish_collection_apply(uuid) security definer;
alter function private.add_collection_item_apply(uuid, uuid) security definer;
alter function private.remove_collection_item_apply(uuid, uuid) security definer;

create function public.create_work(
  p_kind public.work_kind, p_lang public.content_lang, p_slug text, p_title text)
returns uuid language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.create_work_apply(p_kind, p_lang, p_slug, p_title);
end;
$$;

create function public.publish_work(p_work_id uuid, p_expected_version integer)
returns public.works language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.publish_work_apply(p_work_id, p_expected_version);
end;
$$;

create function public.unpublish_work(p_work_id uuid)
returns public.works language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.unpublish_work_apply(p_work_id);
end;
$$;

create function public.trash_work(p_work_id uuid)
returns public.works language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.trash_work_apply(p_work_id);
end;
$$;

create function public.restore_work(p_work_id uuid)
returns public.works language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.restore_work_apply(p_work_id);
end;
$$;

create function public.create_section(p_work_id uuid, p_title text, p_slug text)
returns uuid language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.create_section_apply(p_work_id, p_title, p_slug);
end;
$$;

create function public.publish_section(p_section_id uuid, p_expected_version integer)
returns public.work_sections language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.publish_section_apply(p_section_id, p_expected_version);
end;
$$;

create function public.unpublish_section(p_section_id uuid)
returns public.work_sections language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.unpublish_section_apply(p_section_id);
end;
$$;

create function public.trash_section(p_section_id uuid)
returns public.work_sections language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.trash_section_apply(p_section_id);
end;
$$;

create function public.restore_section(p_section_id uuid)
returns public.work_sections language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.restore_section_apply(p_section_id);
end;
$$;

create function public.restore_section_revision(
  p_section_id uuid, p_revision_id uuid, p_expected_version integer)
returns table (outcome text, new_version integer, saved_at timestamp with time zone)
language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return query select * from private.restore_section_revision_apply(
    p_section_id, p_revision_id, p_expected_version);
end;
$$;

create function public.restore_work_revision(
  p_work_id uuid, p_revision_id uuid, p_expected_version integer)
returns table (outcome text, new_version integer, saved_at timestamp with time zone)
language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return query select * from private.restore_work_revision_apply(
    p_work_id, p_revision_id, p_expected_version);
end;
$$;

create function public.save_manga_draft(
  p_section_id uuid, p_expected_version integer, p_title text, p_manga_doc jsonb)
returns table (outcome text, new_version integer, saved_at timestamp with time zone)
language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return query select * from private.save_manga_draft_apply(
    p_section_id, p_expected_version, p_title, p_manga_doc);
end;
$$;

create function public.save_section_draft(
  p_section_id uuid, p_expected_version integer, p_title text, p_doc jsonb, p_mode text)
returns table (outcome text, new_version integer, saved_at timestamp with time zone)
language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return query select * from private.save_section_draft_apply(
    p_section_id, p_expected_version, p_title, p_doc, p_mode);
end;
$$;

create function public.save_work_draft(
  p_work_id uuid, p_expected_version integer, p_title text, p_doc jsonb, p_mode text)
returns table (outcome text, new_version integer, saved_at timestamp with time zone)
language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return query select * from private.save_work_draft_apply(
    p_work_id, p_expected_version, p_title, p_doc, p_mode);
end;
$$;

create function public.publish_collection(p_collection_id uuid)
returns public.collections language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.publish_collection_apply(p_collection_id);
end;
$$;

create function public.unpublish_collection(p_collection_id uuid)
returns public.collections language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.unpublish_collection_apply(p_collection_id);
end;
$$;

create function public.add_collection_item(p_collection_id uuid, p_work_id uuid)
returns integer language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.add_collection_item_apply(p_collection_id, p_work_id);
end;
$$;

create function public.remove_collection_item(p_collection_id uuid, p_work_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  perform private.remove_collection_item_apply(p_collection_id, p_work_id);
end;
$$;

-- ── 2. Column privileges (A) ──────────────────────────────────────────────────────────────
-- RLS is unchanged: it already restricts every write to the aal2 administrator. These revokes
-- close the administrator's own direct path around the controlled functions. Delete rights
-- are unchanged (purge functions, part and collection-item removal). postgres and
-- service_role keep full privileges for recovery.
revoke insert, update on public.works from authenticated;
revoke insert, update on public.work_sections from authenticated;
revoke insert, update on public.collection_items from authenticated;
revoke insert, update on public.work_revisions from authenticated;
revoke insert, update on public.collections from authenticated;
grant insert (id, kind, lang, slug, title, description, cover_media_id)
  on public.collections to authenticated;
grant update (slug, title, description, cover_media_id) on public.collections to authenticated;
revoke insert, update on public.work_parts from authenticated;
grant update (slug, title, cover_media_id) on public.work_parts to authenticated;

-- ── 3. Per-work reading direction (D) ─────────────────────────────────────────────────────
-- A display setting like the cover: applies immediately, not part of the published snapshot
-- (M6-2). Readers see it only for works RLS shows them (table-level select).
alter table public.works add column reading_direction text not null default 'ltr'
  constraint works_reading_direction_check check (reading_direction in ('ltr', 'rtl'));

-- ── 4. New controlled functions ───────────────────────────────────────────────────────────

-- Cover or PDF of a work (was a direct update). works_check_media still validates the file.
create function private.set_work_media_apply(p_work_id uuid, p_slot text, p_media_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_slug text;
begin
  perform private.require_admin_aal2();
  if p_slot is null or p_slot not in ('cover', 'pdf') then
    raise exception 'Slot must be cover or pdf.' using errcode = '22023';
  end if;
  if p_slot = 'cover' then
    update public.works set cover_media_id = p_media_id where id = p_work_id returning slug into v_slug;
  else
    update public.works set pdf_media_id = p_media_id where id = p_work_id returning slug into v_slug;
  end if;
  if v_slug is null then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  return v_slug;
end;
$$;

create function public.set_work_media(p_work_id uuid, p_slot text, p_media_id uuid)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.set_work_media_apply(p_work_id, p_slot, p_media_id);
end;
$$;

-- Reading direction of a manga or illustrated work (D).
create function private.set_work_reading_direction_apply(p_work_id uuid, p_direction text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_work public.works;
begin
  perform private.require_admin_aal2();
  select * into v_work from public.works where id = p_work_id for update;
  if not found then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  if v_work.kind not in ('manga', 'illustrated') then
    raise exception 'Only manga and illustrated works have a reading direction.' using errcode = '22023';
  end if;
  update public.works set reading_direction = p_direction where id = p_work_id;
  return v_work.slug;
end;
$$;

create function public.set_work_reading_direction(p_work_id uuid, p_direction text)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.set_work_reading_direction_apply(p_work_id, p_direction);
end;
$$;

-- Part and cover of a chapter (was a direct update). The composite foreign key keeps the part
-- in the chapter's own work; work_sections_check_media validates the cover.
create function private.set_chapter_details_apply(
  p_work_id uuid, p_section_id uuid, p_part_id uuid, p_cover_media_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  update public.work_sections set part_id = p_part_id, cover_media_id = p_cover_media_id
  where id = p_section_id and work_id = p_work_id and deleted_at is null;
  if not found then
    raise exception 'Chapter not found.' using errcode = 'P0002';
  end if;
end;
$$;

create function public.set_chapter_details(
  p_work_id uuid, p_section_id uuid, p_part_id uuid, p_cover_media_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  perform private.set_chapter_details_apply(p_work_id, p_section_id, p_part_id, p_cover_media_id);
end;
$$;

-- The author's unsaved text kept as a revision (was a direct insert with a client-chosen
-- reason). The reason is fixed; the chapter must belong to the work.
create function private.keep_unsaved_copy_apply(
  p_work_id uuid, p_section_id uuid, p_title text, p_doc jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform private.require_admin_aal2();
  if not exists (select 1 from public.works where id = p_work_id) then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  if p_section_id is not null and not exists (
    select 1 from public.work_sections where id = p_section_id and work_id = p_work_id
  ) then
    raise exception 'Chapter not found.' using errcode = 'P0002';
  end if;
  insert into public.work_revisions (work_id, section_id, title, doc, reason)
  values (p_work_id, p_section_id, p_title, p_doc, 'unsaved_copy')
  returning id into v_id;
  return v_id;
end;
$$;

create function public.keep_unsaved_copy(
  p_work_id uuid, p_section_id uuid, p_title text, p_doc jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.keep_unsaved_copy_apply(p_work_id, p_section_id, p_title, p_doc);
end;
$$;

-- A new part, placed last (was a direct insert with a client-computed position).
create function private.create_part_apply(
  p_work_id uuid, p_slug text, p_title text, p_cover_media_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform private.require_admin_aal2();
  perform 1 from public.works where id = p_work_id and deleted_at is null for update;
  if not found then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  insert into public.work_parts (work_id, position, slug, title, cover_media_id)
  values (p_work_id,
          coalesce((select max(position) from public.work_parts where work_id = p_work_id), 0) + 1,
          p_slug, p_title, p_cover_media_id)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.create_part(
  p_work_id uuid, p_slug text, p_title text, p_cover_media_id uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.create_part_apply(p_work_id, p_slug, p_title, p_cover_media_id);
end;
$$;

-- B (OI-36): swaps a part with its neighbour in one transaction and audits the move; the
-- move_section technique.
create function private.move_part_audited(p_part_id uuid, p_direction integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_part public.work_parts;
  v_other public.work_parts;
begin
  perform private.require_admin_aal2();
  if p_direction is null or p_direction not in (-1, 1) then
    raise exception 'Direction must be -1 or 1.' using errcode = '22023';
  end if;
  select * into v_part from public.work_parts where id = p_part_id;
  if not found then
    raise exception 'Part not found.' using errcode = 'P0002';
  end if;
  perform 1 from public.work_parts where work_id = v_part.work_id for update;

  select * into v_other from public.work_parts p
  where p.work_id = v_part.work_id
    and case when p_direction < 0 then p.position < v_part.position
             else p.position > v_part.position end
  order by case when p_direction < 0 then -p.position else p.position end
  limit 1;
  if not found then
    return false;
  end if;

  -- work_parts_position_key is deferrable initially deferred: checked at commit.
  update public.work_parts set position = v_other.position where id = v_part.id;
  update public.work_parts set position = v_part.position where id = v_other.id;
  perform private.audit('part.moved', 'work_parts', v_part.id, jsonb_build_object(
    'work_id', v_part.work_id, 'from', v_part.position, 'to', v_other.position,
    'swapped_with', v_other.id));
  return true;
end;
$$;

create function public.move_part(p_part_id uuid, p_direction integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.move_part_audited(p_part_id, p_direction);
end;
$$;

-- ── 5. Audit of settings and structure changes (C) ────────────────────────────────────────
-- Identifiers and values only, never titles or text. An entry only when a value changes.
-- '{}' when unchanged, else {key: {from, to}} (a null side is kept as JSON null).
create function private.audit_change(p_key text, p_old anyelement, p_new anyelement)
returns jsonb language sql immutable set search_path = '' as $$
  select case when p_old is distinct from p_new
              then jsonb_build_object(p_key, jsonb_build_object('from', to_jsonb(p_old), 'to', to_jsonb(p_new)))
              else '{}'::jsonb end;
$$;

create function private.audit_work_settings()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb :=
    private.audit_change('cover_media_id', old.cover_media_id, new.cover_media_id)
    || private.audit_change('pdf_media_id', old.pdf_media_id, new.pdf_media_id)
    || private.audit_change('pdf_download_allowed', old.pdf_download_allowed, new.pdf_download_allowed)
    || private.audit_change('reading_direction', old.reading_direction, new.reading_direction);
begin
  if v_meta <> '{}'::jsonb then
    perform private.audit('work.settings_changed', 'works', new.id, v_meta);
  end if;
  return null;
end;
$$;

create function private.audit_section_details()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb :=
    private.audit_change('part_id', old.part_id, new.part_id)
    || private.audit_change('cover_media_id', old.cover_media_id, new.cover_media_id);
begin
  if v_meta <> '{}'::jsonb then
    perform private.audit('section.details_changed', 'work_sections', new.id,
      v_meta || jsonb_build_object('work_id', new.work_id));
  end if;
  return null;
end;
$$;

create function private.audit_collection_settings()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := private.audit_change('cover_media_id', old.cover_media_id, new.cover_media_id);
begin
  if v_meta <> '{}'::jsonb then
    perform private.audit('collection.settings_changed', 'collections', new.id, v_meta);
  end if;
  return null;
end;
$$;

create trigger works_settings_audit
  after update of cover_media_id, pdf_media_id, pdf_download_allowed, reading_direction
  on public.works for each row execute function private.audit_work_settings();
create trigger work_sections_details_audit after update of part_id, cover_media_id
  on public.work_sections for each row execute function private.audit_section_details();
create trigger collections_settings_audit after update of cover_media_id
  on public.collections for each row execute function private.audit_collection_settings();

-- ── 6. Privileges for the functions above ─────────────────────────────────────────────────
revoke all on function
  private.create_work_apply(public.work_kind, public.content_lang, text, text),
  private.publish_work_apply(uuid, integer),
  private.unpublish_work_apply(uuid),
  private.trash_work_apply(uuid),
  private.restore_work_apply(uuid),
  private.create_section_apply(uuid, text, text),
  private.publish_section_apply(uuid, integer),
  private.unpublish_section_apply(uuid),
  private.trash_section_apply(uuid),
  private.restore_section_apply(uuid),
  private.restore_section_revision_apply(uuid, uuid, integer),
  private.restore_work_revision_apply(uuid, uuid, integer),
  private.save_manga_draft_apply(uuid, integer, text, jsonb),
  private.save_section_draft_apply(uuid, integer, text, jsonb, text),
  private.save_work_draft_apply(uuid, integer, text, jsonb, text),
  private.publish_collection_apply(uuid),
  private.unpublish_collection_apply(uuid),
  private.add_collection_item_apply(uuid, uuid),
  private.remove_collection_item_apply(uuid, uuid),
  private.set_work_media_apply(uuid, text, uuid),
  private.set_work_reading_direction_apply(uuid, text),
  private.set_chapter_details_apply(uuid, uuid, uuid, uuid),
  private.keep_unsaved_copy_apply(uuid, uuid, text, jsonb),
  private.create_part_apply(uuid, text, text, uuid),
  private.move_part_audited(uuid, integer)
from public, anon, authenticated;
grant execute on function
  private.create_work_apply(public.work_kind, public.content_lang, text, text),
  private.publish_work_apply(uuid, integer),
  private.unpublish_work_apply(uuid),
  private.trash_work_apply(uuid),
  private.restore_work_apply(uuid),
  private.create_section_apply(uuid, text, text),
  private.publish_section_apply(uuid, integer),
  private.unpublish_section_apply(uuid),
  private.trash_section_apply(uuid),
  private.restore_section_apply(uuid),
  private.restore_section_revision_apply(uuid, uuid, integer),
  private.restore_work_revision_apply(uuid, uuid, integer),
  private.save_manga_draft_apply(uuid, integer, text, jsonb),
  private.save_section_draft_apply(uuid, integer, text, jsonb, text),
  private.save_work_draft_apply(uuid, integer, text, jsonb, text),
  private.publish_collection_apply(uuid),
  private.unpublish_collection_apply(uuid),
  private.add_collection_item_apply(uuid, uuid),
  private.remove_collection_item_apply(uuid, uuid),
  private.set_work_media_apply(uuid, text, uuid),
  private.set_work_reading_direction_apply(uuid, text),
  private.set_chapter_details_apply(uuid, uuid, uuid, uuid),
  private.keep_unsaved_copy_apply(uuid, uuid, text, jsonb),
  private.create_part_apply(uuid, text, text, uuid),
  private.move_part_audited(uuid, integer)
to authenticated, service_role;

revoke all on function private.audit_change(text, anyelement, anyelement),
  private.audit_work_settings(), private.audit_section_details(),
  private.audit_collection_settings()
from public, anon, authenticated;

revoke all on function
  public.create_work(public.work_kind, public.content_lang, text, text),
  public.publish_work(uuid, integer),
  public.unpublish_work(uuid),
  public.trash_work(uuid),
  public.restore_work(uuid),
  public.create_section(uuid, text, text),
  public.publish_section(uuid, integer),
  public.unpublish_section(uuid),
  public.trash_section(uuid),
  public.restore_section(uuid),
  public.restore_section_revision(uuid, uuid, integer),
  public.restore_work_revision(uuid, uuid, integer),
  public.save_manga_draft(uuid, integer, text, jsonb),
  public.save_section_draft(uuid, integer, text, jsonb, text),
  public.save_work_draft(uuid, integer, text, jsonb, text),
  public.publish_collection(uuid),
  public.unpublish_collection(uuid),
  public.add_collection_item(uuid, uuid),
  public.remove_collection_item(uuid, uuid),
  public.set_work_media(uuid, text, uuid),
  public.set_work_reading_direction(uuid, text),
  public.set_chapter_details(uuid, uuid, uuid, uuid),
  public.keep_unsaved_copy(uuid, uuid, text, jsonb),
  public.create_part(uuid, text, text, uuid),
  public.move_part(uuid, integer)
from public, anon, authenticated;
grant execute on function
  public.create_work(public.work_kind, public.content_lang, text, text),
  public.publish_work(uuid, integer),
  public.unpublish_work(uuid),
  public.trash_work(uuid),
  public.restore_work(uuid),
  public.create_section(uuid, text, text),
  public.publish_section(uuid, integer),
  public.unpublish_section(uuid),
  public.trash_section(uuid),
  public.restore_section(uuid),
  public.restore_section_revision(uuid, uuid, integer),
  public.restore_work_revision(uuid, uuid, integer),
  public.save_manga_draft(uuid, integer, text, jsonb),
  public.save_section_draft(uuid, integer, text, jsonb, text),
  public.save_work_draft(uuid, integer, text, jsonb, text),
  public.publish_collection(uuid),
  public.unpublish_collection(uuid),
  public.add_collection_item(uuid, uuid),
  public.remove_collection_item(uuid, uuid),
  public.set_work_media(uuid, text, uuid),
  public.set_work_reading_direction(uuid, text),
  public.set_chapter_details(uuid, uuid, uuid, uuid),
  public.keep_unsaved_copy(uuid, uuid, text, jsonb),
  public.create_part(uuid, text, text, uuid),
  public.move_part(uuid, integer)
to authenticated;

-- ── 7. E (OI-34 N4): media-public is no longer public ─────────────────────────────────────
-- Empty (checked in section 0) and unused since migration 10; files are delivered only from
-- media-private through the publication-aware media route.
update storage.buckets set public = false where id = 'media-public';
