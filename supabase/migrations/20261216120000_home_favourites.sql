-- Migration 17 · Phase 7 P7-4, D3: the author's home favourites (feature proposal
-- docs/plans/phase-7-feature-proposals.md section 3; owner decisions Q1–Q4, 2026-12-16).
--
-- The column works.featured_rank exists since migration 3 and the catalogue function already
-- returns it (migration 14), but nobody can set it: M6 locked settings without an interface
-- (090_m6_hardening). This migration adds the interface's one write path:
--   A. private.set_featured_works_apply / public.set_featured_works: the aal2 administrator
--      sets at most three published works, in order, in one transaction; anything invalid is
--      refused before any change. Calls are serialised, and a deferred exclusion constraint
--      guarantees that no two works ever share a rank.
--   B. The settings audit trigger covers featured_rank: one audit row per changed work.
--   C. A work that leaves the catalogue (unpublished, back to draft, moved to Trash) loses its
--      rank in the same statement, so the home page never points at a hidden work.
-- No table, column or grant for anon or readers is added; the direct column update stays
-- revoked (M6-4). Every existing row has featured_rank null (verified read-only on the dev
-- project before writing this file), so the constraint cannot fail on existing data.
--
-- Forward-only. Recovery: drop the two functions, the trigger works_featured_rank_clear and
-- the constraint works_featured_rank_distinct; restore audit_work_settings() and the
-- works_settings_audit trigger from migration 7; no data changes.

-- ── A. One rank per work, never two works with the same rank ──────────────────────────────
-- Deferred to the end of the transaction, so a reorder can move ranks between works in one
-- statement.
alter table public.works
  add constraint works_featured_rank_distinct
  exclude using btree (featured_rank with =) where (featured_rank is not null)
  deferrable initially deferred;

create function private.set_featured_works_apply(p_work_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform private.require_admin_aal2();
  if p_work_ids is null then
    raise exception 'Give the favourites as a list (empty to clear them).' using errcode = '22023';
  end if;
  if array_ndims(p_work_ids) > 1 then
    raise exception 'Give the favourites as a simple list.' using errcode = '22023';
  end if;
  v_count := coalesce(cardinality(p_work_ids), 0);
  if v_count > 3 then
    raise exception 'At most three favourites.' using errcode = '22023';
  end if;
  if array_position(p_work_ids, null) is not null then
    raise exception 'A favourite is missing.' using errcode = '22023';
  end if;
  if (select count(distinct id) from unnest(p_work_ids) as t(id)) <> v_count then
    raise exception 'A work can be a favourite only once.' using errcode = '22023';
  end if;

  -- One change at a time: concurrent calls wait here, so the second sees the first's result.
  perform pg_advisory_xact_lock(hashtextextended('public.set_featured_works', 0));
  -- The rows involved: the chosen works and the current favourites.
  perform 1 from public.works w
  where w.id = any (p_work_ids) or w.featured_rank is not null
  order by w.id
  for update;

  -- Only listed works (published, released, not in Trash); protected works may be favourites
  -- (Q4: readers see only their catalogue fields). Checked before any change.
  if (select count(*) from public.works w
      where w.id = any (p_work_ids) and private.is_work_public(w.id)) <> v_count then
    raise exception 'Only published works can be favourites.' using errcode = '22023';
  end if;

  -- Each changed work is updated once (one audit row each): former favourites are cleared,
  -- the chosen ones get ranks 1…n in the given order.
  update public.works set featured_rank = null
  where featured_rank is not null and not (id = any (p_work_ids));
  update public.works w set featured_rank = c.rank
  from (select t.id, t.ord::smallint as rank
        from unnest(p_work_ids) with ordinality as t(id, ord)) c
  where w.id = c.id and w.featured_rank is distinct from c.rank;
  return v_count;
end;
$$;

create function public.set_featured_works(p_work_ids uuid[])
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return private.set_featured_works_apply(p_work_ids);
end;
$$;

revoke all on function private.set_featured_works_apply(uuid[]) from public, anon, authenticated;
grant execute on function private.set_featured_works_apply(uuid[]) to authenticated, service_role;
revoke all on function public.set_featured_works(uuid[]) from public, anon, authenticated;
grant execute on function public.set_featured_works(uuid[]) to authenticated, service_role;

comment on function public.set_featured_works(uuid[]) is
  'D3: the author''s home favourites (at most three published works, in order; aal2, audited).';

-- ── B. Audit: featured_rank joins the work settings (identifiers and values only) ─────────
create or replace function private.audit_work_settings()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb :=
    private.audit_change('cover_media_id', old.cover_media_id, new.cover_media_id)
    || private.audit_change('pdf_media_id', old.pdf_media_id, new.pdf_media_id)
    || private.audit_change('pdf_download_allowed', old.pdf_download_allowed, new.pdf_download_allowed)
    || private.audit_change('reading_direction', old.reading_direction, new.reading_direction)
    || private.audit_change('featured_rank', old.featured_rank, new.featured_rank);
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
    featured_rank
  on public.works for each row execute function private.audit_work_settings();

-- ── C. Leaving the catalogue clears the rank ──────────────────────────────────────────────
-- Whatever path unpublishes a work or moves it to Trash (the workflow functions, recovery as
-- service_role), the rank goes with it. The unpublish or Trash action is itself audited.
create function private.works_featured_rank_clear()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.featured_rank is not null
     and (new.status is distinct from 'published' or new.deleted_at is not null) then
    new.featured_rank := null;
  end if;
  return new;
end;
$$;
revoke all on function private.works_featured_rank_clear() from public, anon, authenticated;

create trigger works_featured_rank_clear
  before update of status, deleted_at on public.works
  for each row execute function private.works_featured_rank_clear();
