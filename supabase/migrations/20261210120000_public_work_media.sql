-- Phase 4 R4 · migration 12: readers find the served copies of a public work's cover and PDF.
--
-- Covers and PDFs point to ORIGINALS (works.cover_media_id, works.pdf_media_id). Visitors may
-- read neither originals nor media.original_id (OI-22), so a public page cannot find the
-- derived copies it is allowed to show (M5 checkpoint 2 proposal, open decision 2). Instead of
-- widening the column grant, one narrow read-only lookup returns exactly those copies, and
-- only while the work is public (published, not in Trash, publication time reached). Nothing
-- else becomes readable: no originals, paths, checksums, file names or draft media.
--
-- Pattern (ADR-020/021): a SECURITY DEFINER helper in `private` (like private.is_media_public)
-- and a SECURITY INVOKER wrapper in `public`. The wrapper is the single, allow-listed
-- exception to the guard "anon cannot execute any function in public" (010_schema_guards).
--
-- Second part (FR-11): the administrator turns PDF downloads on or off for each work through
-- a controlled, audited function (the works columns are not directly writable since M6); the
-- media route sends a PDF as a download only when the lookup above says so.
--
-- Forward-only. Recovery: drop the four functions; no data changes.

create function private.work_served_media(p_work_id uuid)
returns table (
  slot text,
  id uuid,
  kind public.media_kind,
  mime text,
  bytes bigint,
  width integer,
  height integer,
  pages integer,
  alt_text_ne text,
  alt_text_en text,
  download boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case when m.original_id = w.cover_media_id then 'cover' else 'pdf' end,
    m.id, m.kind, m.mime, m.bytes, m.width, m.height, m.pages, m.alt_text_ne, m.alt_text_en,
    -- FR-11: whether readers may download this PDF (never true for a cover).
    m.kind = 'pdf' and w.pdf_download_allowed
  from public.works w
  join public.media m
    on m.role = 'variant'
   and (
     (m.original_id = w.cover_media_id and m.kind = 'image')
     or (m.original_id = w.pdf_media_id and m.kind = 'pdf')
   )
  where w.id = p_work_id
    and private.is_work_public(w.id)
  order by 1, m.width nulls last, m.id;
$$;

revoke all on function private.work_served_media(uuid) from public, anon, authenticated;
grant execute on function private.work_served_media(uuid) to anon, authenticated, service_role;

create function public.work_served_media(p_work_id uuid)
returns table (
  slot text,
  id uuid,
  kind public.media_kind,
  mime text,
  bytes bigint,
  width integer,
  height integer,
  pages integer,
  alt_text_ne text,
  alt_text_en text,
  download boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.work_served_media(p_work_id);
$$;

revoke all on function public.work_served_media(uuid) from public, anon, authenticated;
grant execute on function public.work_served_media(uuid) to anon, authenticated, service_role;

comment on function public.work_served_media(uuid) is
  'Phase 4 R4: derived copies of a public work''s cover and PDF (nothing for non-public works).';

-- ── FR-11: PDF downloads, per work ───────────────────────────────────────────────────────
-- A display setting like the reading direction: applies at once, not part of the published
-- snapshot; audited by the existing works trigger (audit_work_settings covers this column).
create function private.set_work_pdf_download_apply(p_work_id uuid, p_allowed boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_slug text;
begin
  perform private.require_admin_aal2();
  if p_allowed is null then
    raise exception 'Choose whether downloads are allowed.' using errcode = '22023';
  end if;
  update public.works set pdf_download_allowed = p_allowed
  where id = p_work_id returning slug into v_slug;
  if v_slug is null then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  return v_slug;
end;
$$;

create function public.set_work_pdf_download(p_work_id uuid, p_allowed boolean)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  perform private.require_admin_aal2();
  return private.set_work_pdf_download_apply(p_work_id, p_allowed);
end;
$$;

revoke all on function private.set_work_pdf_download_apply(uuid, boolean)
  from public, anon, authenticated;
grant execute on function private.set_work_pdf_download_apply(uuid, boolean)
  to authenticated, service_role;
revoke all on function public.set_work_pdf_download(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.set_work_pdf_download(uuid, boolean)
  to authenticated, service_role;
