-- Phase 3 milestone 3: autosave with conflict detection, revision history and restoration,
-- and the key that protects local recovery copies (ADR-026).
--
-- Everything here runs as the signed-in administrator (SECURITY INVOKER) under the existing
-- RLS policies, and every function first requires an aal2 admin. Nothing is ever deleted
-- except surplus automatic checkpoints; restoring or overwriting first keeps a copy of the
-- text being replaced.

-- ── Revision reasons ────────────────────────────────────────────────────────────────────
--   publish        snapshot taken when publishing (Phase 2)
--   autosave       periodic checkpoint of autosaved text (at most one per 10 minutes)
--   manual         the author pressed Save
--   restore        (Phase 2 value, kept for compatibility; not written any more)
--   before_restore the draft as it was just before a revision was restored
--   replaced       the saved draft as it was before the author overwrote it after a conflict
--   unsaved_copy   the author's unsaved text, kept when they chose the saved version instead
alter table public.work_revisions drop constraint work_revisions_reason_check;
alter table public.work_revisions add constraint work_revisions_reason_check check (
  reason in ('publish', 'autosave', 'manual', 'restore', 'before_restore', 'replaced',
             'unsaved_copy')
);

-- ── Saving a draft ──────────────────────────────────────────────────────────────────────
-- Optimistic concurrency: the caller sends the version it last saw. If the stored draft has
-- moved on (another window or device saved), nothing is written and the outcome is
-- 'conflict' with the stored version, so the editor can ask the author what to do.
--
-- p_mode: 'autosave' | 'manual' | 'overwrite' ('overwrite' = the author chose to keep their
-- text after a conflict; the stored text is kept first as a 'replaced' revision).
create function public.save_work_draft(
  p_work_id uuid,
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
  v_draft public.work_drafts;
  v_checkpoint boolean;
begin
  perform private.require_admin_aal2();
  if p_mode is null or p_mode not in ('autosave', 'manual', 'overwrite') then
    raise exception 'Unknown save mode.' using errcode = '22023';
  end if;

  select * into v_draft from public.work_drafts d where d.work_id = p_work_id for update;
  if not found then
    raise exception 'Draft not found.' using errcode = 'P0002';
  end if;

  if v_draft.version is distinct from p_expected_version then
    return query select 'conflict'::text, v_draft.version, v_draft.updated_at;
    return;
  end if;

  -- Nothing changed: keep the version (other windows stay in step). A manual save still
  -- records a revision unless one with this exact text already exists since the last change.
  if v_draft.title = p_title and v_draft.doc = p_doc then
    if p_mode = 'manual' and not exists (
      select 1 from public.work_revisions r
      where r.work_id = p_work_id and r.section_id is null and r.created_at >= v_draft.updated_at
        and r.title is not distinct from v_draft.title and r.doc = v_draft.doc
    ) then
      insert into public.work_revisions (work_id, title, doc, reason)
      values (p_work_id, v_draft.title, v_draft.doc, 'manual');
    end if;
    return query select 'saved'::text, v_draft.version, v_draft.updated_at;
    return;
  end if;

  if p_mode = 'overwrite' then
    insert into public.work_revisions (work_id, title, doc, reason)
    values (p_work_id, v_draft.title, v_draft.doc, 'replaced');
  end if;

  update public.work_drafts d
  set title = p_title, doc = p_doc, version = d.version + 1
  where d.work_id = p_work_id
  returning * into v_draft;

  v_checkpoint := p_mode in ('manual', 'overwrite') or not exists (
    select 1 from public.work_revisions r
    where r.work_id = p_work_id and r.section_id is null
      and r.created_at > now() - interval '10 minutes'
  );
  if v_checkpoint then
    insert into public.work_revisions (work_id, title, doc, reason)
    values (p_work_id, v_draft.title, v_draft.doc,
            case when p_mode = 'autosave' then 'autosave' else 'manual' end);

    -- Keep the newest 200 automatic checkpoints per work; every other kind is kept.
    delete from public.work_revisions r
    where r.work_id = p_work_id and r.section_id is null and r.reason = 'autosave'
      and r.id not in (
        select r2.id from public.work_revisions r2
        where r2.work_id = p_work_id and r2.section_id is null and r2.reason = 'autosave'
        order by r2.created_at desc, r2.id desc
        limit 200
      );
  end if;

  return query select 'saved'::text, v_draft.version, v_draft.updated_at;
end;
$$;

-- ── Restoring a revision ────────────────────────────────────────────────────────────────
-- Same concurrency check as saving. The current draft is always kept first as a
-- 'before_restore' revision, so a restore never destroys anything and can itself be undone.
create function public.restore_work_revision(
  p_work_id uuid,
  p_revision_id uuid,
  p_expected_version integer
)
returns table (outcome text, new_version integer, saved_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_draft public.work_drafts;
  v_revision public.work_revisions;
begin
  perform private.require_admin_aal2();

  select * into v_draft from public.work_drafts d where d.work_id = p_work_id for update;
  if not found then
    raise exception 'Draft not found.' using errcode = 'P0002';
  end if;

  select * into v_revision from public.work_revisions r
  where r.id = p_revision_id and r.work_id = p_work_id and r.section_id is null;
  if not found then
    raise exception 'Revision not found.' using errcode = 'P0002';
  end if;

  if v_draft.version is distinct from p_expected_version then
    return query select 'conflict'::text, v_draft.version, v_draft.updated_at;
    return;
  end if;

  insert into public.work_revisions (work_id, title, doc, reason)
  values (p_work_id, v_draft.title, v_draft.doc, 'before_restore');

  update public.work_drafts d
  set title = coalesce(v_revision.title, v_draft.title), doc = v_revision.doc,
      version = d.version + 1
  where d.work_id = p_work_id
  returning * into v_draft;

  return query select 'restored'::text, v_draft.version, v_draft.updated_at;
end;
$$;

revoke all on function public.save_work_draft(uuid, integer, text, jsonb, text),
  public.restore_work_revision(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.save_work_draft(uuid, integer, text, jsonb, text),
  public.restore_work_revision(uuid, uuid, integer) to authenticated;

-- ── Local recovery keys ─────────────────────────────────────────────────────────────────
-- The editor keeps an encrypted copy of unsaved text in the browser (IndexedDB) so writing
-- survives a crash or a lost connection. The AES-256-GCM key lives here, readable only by
-- its own administrator in an aal2 session, never in the browser's storage: another account
-- using the same browser (or anyone reading the browser's files) cannot decrypt the copies.
-- The key is generated by the database; clients can't choose it. Deleting it (on sign-out)
-- makes any leftover copies unreadable.
create table public.editor_recovery_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  key bytea not null default extensions.gen_random_bytes(32) check (octet_length(key) = 32),
  created_at timestamptz not null default now()
);
alter table public.editor_recovery_keys enable row level security;

revoke all on public.editor_recovery_keys from anon, authenticated;
grant select, delete on public.editor_recovery_keys to authenticated;
grant insert (user_id) on public.editor_recovery_keys to authenticated;

create policy "editor_recovery_keys: own key, aal2 admin" on public.editor_recovery_keys
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_admin_aal2()));
create policy "editor_recovery_keys: create own key, aal2 admin" on public.editor_recovery_keys
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_admin_aal2()));
create policy "editor_recovery_keys: delete own key, aal2 admin" on public.editor_recovery_keys
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select private.is_admin_aal2()));
