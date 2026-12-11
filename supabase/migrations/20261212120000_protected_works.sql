-- Phase 5 C7 · migration 14: protected literary works (owner-approved 2026-12-12; plan
-- docs/plans/phase-5-c7-protected-works.md, ADR-029).
--
-- Two published access levels: public (anyone) and protected (a signed-in, email-verified
-- reader holding a grant obtained with the work's own key). Every published work stays listed.
--
-- Option R (D8, owner 2026-12-12): row-level protection. A protected work's row (text, search
-- vector and every future column) is readable only with access; the public catalogue reads
-- every listed work through one definer function with an explicit allow-list of fields.
-- Two rules replace the single "public" rule:
--   private.is_work_public(work)  "listed": published, not in Trash, released (unchanged)
--   private.can_read_work(work)   listed AND (public OR aal2 administrator OR a current grant)
--
-- Nothing already stored changes meaning: every existing work becomes `public`, for which every
-- rule below is identical to the previous one. Keys are stored only as bcrypt hashes (pgcrypto),
-- never in plaintext, logs or the audit log.
--
-- Forward-only; one transaction. Recovery: no data is rewritten; dropping the new objects and
-- re-creating the previous policies and helpers (migrations 3, 5, 10, 12, 13) restores the
-- earlier behaviour.

-- ── 0. Preconditions ──────────────────────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pgcrypto') then
    raise exception 'pgcrypto is required (bcrypt hashing of access keys).';
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'works' and column_name = 'access_level') then
    raise exception 'Migration 14 has already been applied.';
  end if;
end;
$$;

-- ── 1. Access level ───────────────────────────────────────────────────────────────────────
create type public.access_level as enum ('public', 'protected');

-- Not writable through the Data API: the administrator has no direct insert or update rights on
-- works since M6; the level changes only through private.set_work_access_level_apply().
alter table public.works add column access_level public.access_level not null default 'public';

-- A protected work's search vector is built from its title and owner-written description only,
-- whoever writes the row (publishing, level changes, recovery). Section 3.8 of the plan.
create function private.works_protected_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.access_level = 'protected' then
    new.search_tsv := private.search_tsv(new.lang, new.title, new.excerpt, null);
  end if;
  return new;
end;
$$;
revoke all on function private.works_protected_search() from public, anon, authenticated;
create trigger works_protected_search before insert or update on public.works
  for each row execute function private.works_protected_search();

-- ── 2. Keys, grants and failed attempts (private: never reachable through the API) ────────
create table private.work_access_keys (
  work_id uuid primary key references public.works (id) on delete cascade,
  -- bcrypt; null after a revocation (the work stays protected; nobody new can unlock it).
  key_hash text check (key_hash is null or key_hash like '$2_$%'),
  -- Only ever increases: a grant is valid only for the version current when it was made.
  key_version integer not null default 0 check (key_version >= 0),
  -- Administrator's pause of new unlocks (D7); existing grants are unaffected.
  unlock_paused boolean not null default false,
  set_at timestamptz,
  set_by uuid
);
alter table private.work_access_keys enable row level security;
revoke all on private.work_access_keys from public, anon, authenticated;

create table private.work_access_grants (
  user_id uuid not null references auth.users (id) on delete cascade,
  work_id uuid not null references public.works (id) on delete cascade,
  key_version integer not null,
  granted_at timestamptz not null default now(),
  primary key (user_id, work_id)
);
create index work_access_grants_work_idx on private.work_access_grants (work_id);
alter table private.work_access_grants enable row level security;
revoke all on private.work_access_grants from public, anon, authenticated;

-- Failed key attempts per work, for the D7 alert only (no key material).
create table private.work_key_failures (
  work_id uuid not null references public.works (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index work_key_failures_work_idx on private.work_key_failures (work_id, created_at desc);
create index work_key_failures_user_idx on private.work_key_failures (user_id);
alter table private.work_key_failures enable row level security;
revoke all on private.work_key_failures from public, anon, authenticated;

-- The account limiter (migration 13) gains the key action.
alter table private.rate_events drop constraint rate_events_action_check;
alter table private.rate_events add constraint rate_events_action_check
  check (action in ('comment', 'comment_edit', 'reaction', 'work_key'));

-- ── 3. The reading rule ───────────────────────────────────────────────────────────────────
-- Evaluated in the database on every request: a key change, key revocation, level change or
-- grant revocation takes effect at the caller's next request (D3).
create function private.can_read_work(p_work_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
      select 1 from public.works w
      where w.id = p_work_id
        and w.status = 'published'
        and w.deleted_at is null
        and w.published_at <= now()
        and (
          w.access_level = 'public'
          or exists (
            select 1
            from private.work_access_grants g
            join private.work_access_keys k on k.work_id = g.work_id
            where g.work_id = w.id
              and g.user_id = auth.uid()
              and g.key_version = k.key_version
              and k.key_hash is not null
          ) and private.is_email_confirmed()
        )
    )
    or coalesce(private.is_admin_aal2(), false);
$$;
revoke all on function private.can_read_work(uuid) from public, anon, authenticated;
grant execute on function private.can_read_work(uuid) to anon, authenticated, service_role;

-- ── 4. Rows: works and chapters ───────────────────────────────────────────────────────────
drop policy "works: published, or admin" on public.works;
create policy "works: readable published works, or admin"
  on public.works for select to anon, authenticated
  using (
    (status = 'published' and deleted_at is null and published_at <= now()
     and (access_level = 'public' or private.can_read_work(id)))
    or (select private.is_admin_aal2())
  );

-- Replaces the definition from migration 7 (publishing workflow), which added `deleted_at`.
drop policy "work_sections: published, or admin" on public.work_sections;
create policy "work_sections: published in readable works, or admin"
  on public.work_sections for select to anon, authenticated
  using (
    (status = 'published' and deleted_at is null and private.can_read_work(work_id))
    or (select private.is_admin_aal2())
  );

-- Chapters (and through them parts, part covers and manga pages) need access (D5).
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
      and private.can_read_work(s.work_id)
  );
$$;

-- ── 5. Media and Storage ──────────────────────────────────────────────────────────────────
-- The work's designated catalogue cover and collection covers stay reachable without a key;
-- the PDF, chapter and part covers and manga or illustration pages need access. Storage
-- follows (private.is_media_object_public calls this function).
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
      where private.is_section_public(s.id));
$$;

-- The served copies of a work's cover (listed) and PDF (readable). Same columns as before.
create or replace function private.work_served_media(p_work_id uuid)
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
    m.kind = 'pdf' and w.pdf_download_allowed
  from public.works w
  join public.media m
    on m.role = 'variant'
   and (
     (m.original_id = w.cover_media_id and m.kind = 'image')
     or (m.original_id = w.pdf_media_id and m.kind = 'pdf' and private.can_read_work(w.id))
   )
  where w.id = p_work_id
    and private.is_work_public(w.id)
  order by 1, m.width nulls last, m.id;
$$;

-- ── 6. Comments, reports, reactions, totals, commenter profiles (D4) ──────────────────────
create or replace function private.can_comment_on(p_work_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_read_work(p_work_id)
    and exists (select 1 from public.works w where w.id = p_work_id and w.comments_enabled);
$$;

drop policy "comments: approved on public works, own, or admin" on public.comments;
create policy "comments: approved on readable works, own, or admin"
  on public.comments for select to anon, authenticated
  using (
    (status = 'approved' and private.can_read_work(work_id))
    or user_id = (select auth.uid())
    or (select private.is_admin_aal2())
  );

drop policy "comments: edit own public, or admin moderates" on public.comments;
create policy "comments: edit own public on readable works, or admin moderates"
  on public.comments for update to authenticated
  using (
    (user_id = (select auth.uid()) and status = 'approved' and private.can_read_work(work_id))
    or (select private.is_admin_aal2())
  )
  with check (
    (user_id = (select auth.uid()) and status = 'approved' and private.can_read_work(work_id))
    or (select private.is_admin_aal2())
  );

drop policy "profiles: public commenters, own, or admin" on public.profiles;
create policy "profiles: visible commenters, own, or admin"
  on public.profiles for select to anon, authenticated
  using (
    id = (select auth.uid())
    or (select private.is_admin_aal2())
    or exists (
      select 1 from public.comments c
      where c.user_id = profiles.id and c.status = 'approved' and private.can_read_work(c.work_id)
    )
  );

drop policy "reactions: add own on public works" on public.reactions;
create policy "reactions: add own on readable works" on public.reactions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_read_work(work_id));

drop policy "comment_reports: report a visible approved comment" on public.comment_reports;
create policy "comment_reports: report a visible approved comment"
  on public.comment_reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and exists (
      select 1 from public.comments c
      where c.id = comment_id and c.status = 'approved' and private.can_read_work(c.work_id)
    )
  );

drop policy "work_engagement: public works, or admin" on public.work_engagement;
create policy "work_engagement: readable works, or admin"
  on public.work_engagement for select to anon, authenticated
  using (private.can_read_work(work_id) or (select private.is_admin_aal2()));

-- ── 7. The public catalogue: an explicit allow-list ───────────────────────────────────────
-- Every listed work, whatever its level. Only these fields; for a protected work the text
-- source and chapter count are null, so no excerpt, opening line or chapter information can be
-- derived from it. Never a whole row.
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
  chapter_count integer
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
    ) end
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
  chapter_count integer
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
  'C7: catalogue fields of every listed work (allow-list); no text for protected works.';

-- ── 8. Key rules (D6) ─────────────────────────────────────────────────────────────────────
-- Characters are Unicode code points after NFC; bcrypt reads at most 72 bytes, so longer keys
-- are refused rather than silently truncated. Messages never contain the key.
create function private.check_access_key(p_work_id uuid, p_key text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_slug text;
  v_title text;
  v_kinds integer;
begin
  if p_key is null then
    raise exception 'Enter a key.' using errcode = '22023';
  end if;
  v_key := normalize(p_key, nfc);
  if v_key <> btrim(v_key, E' \t\n\r ') or v_key ~ '[[:cntrl:]]' then
    raise exception 'A key cannot start or end with a space or contain control characters.'
      using errcode = '22023';
  end if;
  if char_length(v_key) < 12 then
    raise exception 'A key needs at least 12 characters.' using errcode = '22023';
  end if;
  if octet_length(v_key) > 72 then
    raise exception 'A key can be at most 72 bytes (a Devanagari character takes 3).'
      using errcode = '22023';
  end if;
  if (select count(distinct c) from regexp_split_to_table(v_key, '') c) < 5 then
    raise exception 'A key needs at least 5 different characters.' using errcode = '22023';
  end if;
  v_kinds := (v_key ~ '[A-Za-zÀ-ɏऀ-ॣॱ-ॿ]')::integer
           + (v_key ~ '[0-9०-९]')::integer
           + (v_key ~ '[^A-Za-zÀ-ɏऀ-ॣॱ-ॿ0-9०-९]')::integer;
  if v_kinds < 2 then
    raise exception 'A key needs two kinds of characters: letters, digits or other characters.'
      using errcode = '22023';
  end if;
  select w.slug, coalesce(w.title, d.title) into v_slug, v_title
  from public.works w left join public.work_drafts d on d.work_id = w.id
  where w.id = p_work_id;
  if (char_length(v_slug) >= 4 and strpos(lower(v_key), lower(v_slug)) > 0)
     or (char_length(v_title) >= 4 and strpos(lower(v_key), lower(v_title)) > 0) then
    raise exception 'A key cannot contain the work''s title or address.' using errcode = '22023';
  end if;
  return v_key;
end;
$$;
revoke all on function private.check_access_key(uuid, text) from public, anon, authenticated;
grant execute on function private.check_access_key(uuid, text) to authenticated;

-- ── 9. Administrator controls (D9, D10): aal2, audited, never the key ─────────────────────
-- Sets the level; a key is required when the work becomes protected, and a work that has been
-- public needs the explicit acknowledgement that earlier copies cannot be recalled (D10).
create function private.set_work_access_level_apply(
  p_work_id uuid, p_level public.access_level, p_key text, p_acknowledge_copies boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_work public.works;
  v_key text;
begin
  perform private.require_admin_aal2();
  select * into v_work from public.works where id = p_work_id and deleted_at is null for update;
  if not found then
    raise exception 'Work not found.' using errcode = 'P0002';
  end if;
  if v_work.access_level = p_level then
    return;
  end if;
  insert into private.work_access_keys (work_id) values (p_work_id) on conflict (work_id) do nothing;
  perform 1 from private.work_access_keys where work_id = p_work_id for update;

  if p_level = 'protected' then
    if v_work.published_at is not null and not coalesce(p_acknowledge_copies, false) then
      raise exception 'Confirm that copies made while the work was public cannot be recalled.'
        using errcode = '22023';
    end if;
    v_key := private.check_access_key(p_work_id, p_key);
    update private.work_access_keys
    set key_hash = extensions.crypt(v_key, extensions.gen_salt('bf', 12)),
        key_version = key_version + 1, unlock_paused = false, set_at = now(), set_by = auth.uid()
    where work_id = p_work_id;
  else
    update private.work_access_keys
    set key_hash = null, key_version = key_version + 1, unlock_paused = false,
        set_at = now(), set_by = auth.uid()
    where work_id = p_work_id;
  end if;

  update public.works
  set access_level = p_level,
      -- Back to public: the full search vector again (protected: the trigger narrows it).
      search_tsv = case when p_level = 'public' and published_doc is not null
                        then private.search_tsv(lang, title, excerpt, private.doc_text(published_doc))
                        else search_tsv end
  where id = p_work_id;
  perform private.audit('work.access_level_changed', 'works', p_work_id,
    jsonb_build_object('from', v_work.access_level, 'to', p_level));
end;
$$;

-- A new key for a protected work: every earlier grant ends at the next request.
create function private.change_work_access_key_apply(p_work_id uuid, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
begin
  perform private.require_admin_aal2();
  perform 1 from public.works
  where id = p_work_id and deleted_at is null and access_level = 'protected' for update;
  if not found then
    raise exception 'Only a protected work has a key.' using errcode = '22023';
  end if;
  v_key := private.check_access_key(p_work_id, p_key);
  update private.work_access_keys
  set key_hash = extensions.crypt(v_key, extensions.gen_salt('bf', 12)),
      key_version = key_version + 1, set_at = now(), set_by = auth.uid()
  where work_id = p_work_id;
  perform private.audit('work.access_key_set', 'works', p_work_id, '{}'::jsonb);
end;
$$;

-- Revokes the key: the work stays protected and listed; nobody can unlock it until a new key
-- is set; every grant ends.
create function private.revoke_work_access_key_apply(p_work_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  update private.work_access_keys
  set key_hash = null, key_version = key_version + 1, set_at = now(), set_by = auth.uid()
  where work_id = p_work_id;
  if not found then
    raise exception 'This work has no key.' using errcode = '22023';
  end if;
  perform private.audit('work.access_key_revoked', 'works', p_work_id, '{}'::jsonb);
end;
$$;

-- Ends one reader's grant. They can unlock again while they still know the current key.
create function private.revoke_work_access_grant_apply(p_work_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  delete from private.work_access_grants where work_id = p_work_id and user_id = p_user_id;
  if not found then
    raise exception 'No such grant.' using errcode = 'P0002';
  end if;
  perform private.audit('work.access_grant_revoked', 'works', p_work_id,
    jsonb_build_object('user_id', p_user_id));
end;
$$;

-- Pauses or resumes new unlocks (D7). Existing grants keep working.
create function private.set_work_unlock_paused_apply(p_work_id uuid, p_paused boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  update private.work_access_keys set unlock_paused = p_paused where work_id = p_work_id;
  if not found then
    raise exception 'This work has no key.' using errcode = '22023';
  end if;
  perform private.audit(
    case when p_paused then 'work.unlock_paused' else 'work.unlock_resumed' end,
    'works', p_work_id, '{}'::jsonb);
end;
$$;

-- The administrator's view of a work's access: no hash, no key.
create function private.admin_work_access(p_work_id uuid)
returns table (
  access_level public.access_level,
  has_key boolean,
  key_version integer,
  key_set_at timestamptz,
  unlock_paused boolean,
  active_grants integer,
  last_alert_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return query
  select w.access_level, k.key_hash is not null, coalesce(k.key_version, 0), k.set_at,
         coalesce(k.unlock_paused, false),
         (select count(*)::integer from private.work_access_grants g
          where g.work_id = w.id and g.key_version = k.key_version and k.key_hash is not null),
         (select max(a.created_at) from public.audit_log a
          where a.entity = 'works' and a.entity_id = w.id
            and a.action = 'work.access_key_attack_suspected')
  from public.works w left join private.work_access_keys k on k.work_id = w.id
  where w.id = p_work_id;
end;
$$;

create function private.admin_work_access_grants(p_work_id uuid)
returns table (user_id uuid, display_name text, granted_at timestamptz, current boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return query
  select g.user_id, p.display_name, g.granted_at,
         g.key_version = k.key_version and k.key_hash is not null
  from private.work_access_grants g
  join private.work_access_keys k on k.work_id = g.work_id
  left join public.profiles p on p.id = g.user_id
  where g.work_id = p_work_id
  order by g.granted_at desc;
end;
$$;

revoke all on function
  private.set_work_access_level_apply(uuid, public.access_level, text, boolean),
  private.change_work_access_key_apply(uuid, text),
  private.revoke_work_access_key_apply(uuid),
  private.revoke_work_access_grant_apply(uuid, uuid),
  private.set_work_unlock_paused_apply(uuid, boolean),
  private.admin_work_access(uuid),
  private.admin_work_access_grants(uuid)
  from public, anon, authenticated;
grant execute on function
  private.set_work_access_level_apply(uuid, public.access_level, text, boolean),
  private.change_work_access_key_apply(uuid, text),
  private.revoke_work_access_key_apply(uuid),
  private.revoke_work_access_grant_apply(uuid, uuid),
  private.set_work_unlock_paused_apply(uuid, boolean),
  private.admin_work_access(uuid),
  private.admin_work_access_grants(uuid)
  to authenticated;

-- ── 10. Redeeming a key (D7): one comparison, the same answer for every failure ───────────
-- Returns 'granted', 'invalid' or 'unavailable' (unlocks paused), or raises PT429 at the
-- account limit. A wrong key RETURNS (never raises), so the attempt and the failure count
-- commit; anything failing after the attempt is recorded is caught and answered 'invalid',
-- so the attempt is never rolled back.
create function private.redeem_work_key(p_work_id uuid, p_key text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_key text := normalize(coalesce(p_key, ''), nfc);
  v_hash text;
  v_ref text;
  v_version integer;
  v_paused boolean;
  v_readable_level boolean;
  v_exists boolean;
  v_match boolean;
begin
  if v_user is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if private.is_admin() then
    raise exception 'Administrators read every work without a key.' using errcode = '42501';
  end if;
  if not private.is_email_confirmed() then
    raise exception 'Confirm your email address first.' using errcode = '42501';
  end if;
  -- Per account: 5 a minute, 20 a day, successes included; serialised per account.
  perform private.take_rate('work_key', 5, 20);

  begin
    -- The hash and its version in one statement: a rotation committing later makes this grant
    -- dead on arrival (its version is no longer current).
    select k.key_hash, k.key_version, coalesce(k.unlock_paused, false),
           w.access_level = 'protected' and w.status = 'published' and w.deleted_at is null
             and w.published_at <= now(),
           true
      into v_hash, v_version, v_paused, v_readable_level, v_exists
      from public.works w left join private.work_access_keys k on k.work_id = w.id
      where w.id = p_work_id;

    -- Always exactly one bcrypt computation, against a fresh salt when there is no hash.
    v_ref := coalesce(v_hash, extensions.gen_salt('bf', 12));
    v_match := extensions.crypt(v_key, v_ref) = v_ref;

    -- Paused (D7): the same "try again later" for everyone; not counted as a failure.
    if coalesce(v_paused, false) then
      return 'unavailable';
    end if;

    if v_match and v_hash is not null and coalesce(v_readable_level, false)
       and octet_length(v_key) <= 72 and char_length(v_key) >= 12 then
      insert into private.work_access_grants (user_id, work_id, key_version)
      values (v_user, p_work_id, v_version)
      on conflict (user_id, work_id)
        do update set key_version = excluded.key_version, granted_at = now();
      perform private.audit('work.access_granted', 'works', p_work_id,
        jsonb_build_object('user_id', v_user));
      return 'granted';
    end if;

    if coalesce(v_exists, false) then
      perform private.note_key_failure(p_work_id, v_user);
    end if;
    return 'invalid';
  exception when others then
    -- The reader learns nothing; the attempt recorded by take_rate stays committed. The server
    -- log gets the error code only (never the key).
    raise warning 'redeem_work_key: unexpected error %', sqlstate;
    return 'invalid';
  end;
end;
$$;

-- Records a failure and writes at most one alert per work per hour when more than 50 failures
-- from at least 3 accounts arrive within an hour (D7). Never locks anyone out.
create function private.note_key_failure(p_work_id uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_failures integer;
  v_accounts integer;
begin
  insert into private.work_key_failures (work_id, user_id) values (p_work_id, p_user);
  -- One alert decision per work at a time.
  perform pg_advisory_xact_lock(hashtextextended('work_key_alert:' || p_work_id::text, 0));
  delete from private.work_key_failures
  where work_id = p_work_id and created_at < now() - interval '2 days';
  select count(*), count(distinct user_id) into v_failures, v_accounts
  from private.work_key_failures
  where work_id = p_work_id and created_at > now() - interval '1 hour';
  if v_failures > 50 and v_accounts >= 3 and not exists (
    select 1 from public.audit_log a
    where a.entity = 'works' and a.entity_id = p_work_id
      and a.action = 'work.access_key_attack_suspected'
      and a.created_at > now() - interval '1 hour'
  ) then
    insert into public.audit_log (actor_id, action, entity, entity_id, meta)
    values (null, 'work.access_key_attack_suspected', 'works', p_work_id,
            jsonb_build_object('failures_last_hour', v_failures, 'accounts', v_accounts));
  end if;
end;
$$;

revoke all on function private.redeem_work_key(uuid, text), private.note_key_failure(uuid, uuid)
  from public, anon, authenticated;
grant execute on function private.redeem_work_key(uuid, text) to authenticated;

-- ── 11. Reader-facing helpers ─────────────────────────────────────────────────────────────
-- The caller's state for one work: 'public', 'granted', 'locked', or null when not listed.
create function private.work_access_state(p_work_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not private.is_work_public(p_work_id) then null
    when (select w.access_level from public.works w where w.id = p_work_id) = 'public' then 'public'
    when private.can_read_work(p_work_id) then 'granted'
    else 'locked'
  end;
$$;

-- The caller's own grants (account page, data export): every grant row they hold, with the
-- work's address and title only while the work is listed (an unpublished or trashed work's
-- title is not revealed to former readers), and whether the grant is still valid.
create function private.my_work_grants()
returns table (work_id uuid, slug text, title text, granted_at timestamptz, current boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select g.work_id,
         case when private.is_work_public(w.id) then w.slug end,
         case when private.is_work_public(w.id) then w.title end,
         g.granted_at,
         g.key_version = k.key_version and k.key_hash is not null
           and w.access_level = 'protected' and private.is_work_public(w.id)
  from private.work_access_grants g
  join public.works w on w.id = g.work_id
  join private.work_access_keys k on k.work_id = g.work_id
  where g.user_id = auth.uid()
  order by g.granted_at desc;
$$;

revoke all on function private.work_access_state(uuid), private.my_work_grants()
  from public, anon, authenticated;
grant execute on function private.work_access_state(uuid), private.my_work_grants()
  to authenticated;

-- ── 12. Public wrappers (SECURITY INVOKER; ADR-020/021) ───────────────────────────────────
create function public.redeem_work_key(p_work_id uuid, p_key text)
returns text language sql volatile security invoker set search_path = ''
as $$ select private.redeem_work_key(p_work_id, p_key); $$;

create function public.work_access_state(p_work_id uuid)
returns text language sql stable security invoker set search_path = ''
as $$ select private.work_access_state(p_work_id); $$;

create function public.my_work_grants()
returns table (work_id uuid, slug text, title text, granted_at timestamptz, current boolean)
language sql stable security invoker set search_path = ''
as $$ select * from private.my_work_grants(); $$;

create function public.set_work_access_level(
  p_work_id uuid, p_level public.access_level, p_key text default null,
  p_acknowledge_copies boolean default false
)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.set_work_access_level_apply(p_work_id, p_level, p_key, p_acknowledge_copies); $$;

create function public.change_work_access_key(p_work_id uuid, p_key text)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.change_work_access_key_apply(p_work_id, p_key); $$;

create function public.revoke_work_access_key(p_work_id uuid)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.revoke_work_access_key_apply(p_work_id); $$;

create function public.revoke_work_access_grant(p_work_id uuid, p_user_id uuid)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.revoke_work_access_grant_apply(p_work_id, p_user_id); $$;

create function public.set_work_unlock_paused(p_work_id uuid, p_paused boolean)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.set_work_unlock_paused_apply(p_work_id, p_paused); $$;

create function public.admin_work_access(p_work_id uuid)
returns table (
  access_level public.access_level, has_key boolean, key_version integer,
  key_set_at timestamptz, unlock_paused boolean, active_grants integer,
  last_alert_at timestamptz
)
language sql stable security invoker set search_path = ''
as $$ select * from private.admin_work_access(p_work_id); $$;

create function public.admin_work_access_grants(p_work_id uuid)
returns table (user_id uuid, display_name text, granted_at timestamptz, current boolean)
language sql stable security invoker set search_path = ''
as $$ select * from private.admin_work_access_grants(p_work_id); $$;

revoke all on function
  public.redeem_work_key(uuid, text),
  public.work_access_state(uuid),
  public.my_work_grants(),
  public.set_work_access_level(uuid, public.access_level, text, boolean),
  public.change_work_access_key(uuid, text),
  public.revoke_work_access_key(uuid),
  public.revoke_work_access_grant(uuid, uuid),
  public.set_work_unlock_paused(uuid, boolean),
  public.admin_work_access(uuid),
  public.admin_work_access_grants(uuid)
  from public, anon, authenticated;
grant execute on function
  public.redeem_work_key(uuid, text),
  public.work_access_state(uuid),
  public.my_work_grants(),
  public.set_work_access_level(uuid, public.access_level, text, boolean),
  public.change_work_access_key(uuid, text),
  public.revoke_work_access_key(uuid),
  public.revoke_work_access_grant(uuid, uuid),
  public.set_work_unlock_paused(uuid, boolean),
  public.admin_work_access(uuid),
  public.admin_work_access_grants(uuid)
  to authenticated, service_role;
