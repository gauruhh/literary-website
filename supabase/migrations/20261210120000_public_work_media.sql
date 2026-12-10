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
-- Forward-only. Recovery: drop both functions; no data changes.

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
  alt_text_en text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case when m.original_id = w.cover_media_id then 'cover' else 'pdf' end,
    m.id, m.kind, m.mime, m.bytes, m.width, m.height, m.pages, m.alt_text_ne, m.alt_text_en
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
  alt_text_en text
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
