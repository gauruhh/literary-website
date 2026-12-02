-- Phase 2 · 3/7 · Content: media, collections/series, works with separate draft and
-- published versions, sections (chapters), manga pages and revisions.
--
-- Draft/published separation: `works` and `work_sections` hold only the *published* snapshot
-- plus catalogue metadata. Draft text lives in `work_drafts` / `work_section_drafts`, which
-- only an administrator with an MFA session can read. Publishing copies draft → snapshot
-- (20261202120500_publishing.sql).

-- ── Shared check helpers ─────────────────────────────────────────────────────────────────
create function private.is_slug(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$ select p ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(p) <= 120; $$;

-- Text must be NFC (the app normalises before writing; CLAUDE.md rule 2). Nothing else is
-- altered: whitespace, punctuation and line breaks are stored exactly as written.
create function private.is_clean_text(p text, p_max integer)
returns boolean
language sql
immutable
set search_path = ''
as $$ select p is null or (p is nfc normalized and char_length(p) <= p_max); $$;

-- A ProseMirror document: an object whose type is "doc". Full schema validation is done by
-- zod in the app (ST-12); this only guards against storing something else entirely.
create function private.is_doc(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$ select p is null or (jsonb_typeof(p) = 'object' and p ->> 'type' = 'doc'); $$;

revoke all on function private.is_slug(text), private.is_clean_text(text, integer),
  private.is_doc(jsonb) from public, anon, authenticated;
grant execute on function private.is_slug(text), private.is_clean_text(text, integer),
  private.is_doc(jsonb) to anon, authenticated, service_role;

-- ── Media (files themselves live in Storage; see 20261202120600_storage.sql) ─────────────
create table public.media (
  id uuid primary key default gen_random_uuid(),
  kind public.media_kind not null,
  private_path text not null unique,
  -- Set only while a published work uses the file (promoted to the public bucket).
  public_path text unique,
  mime text not null
    check (mime in ('image/jpeg', 'image/png', 'image/webp', 'image/avif', 'application/pdf')),
  bytes bigint not null check (bytes > 0),
  width integer check (width > 0),
  height integer check (height > 0),
  pages integer check (pages > 0),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  variants jsonb not null default '{}'::jsonb check (jsonb_typeof(variants) = 'object'),
  alt_text_ne text check (private.is_clean_text(alt_text_ne, 1000)),
  alt_text_en text check (private.is_clean_text(alt_text_en, 1000)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'pdf') = (mime = 'application/pdf'))
);

-- ── Collections and series ───────────────────────────────────────────────────────────────
create table public.collections (
  id uuid primary key default gen_random_uuid(),
  kind public.collection_kind not null default 'collection',
  status public.publish_state not null default 'draft',
  slug text not null unique check (private.is_slug(slug)),
  lang public.content_lang not null,
  title text not null check (char_length(title) >= 1 and private.is_clean_text(title, 200)),
  description text check (private.is_clean_text(description, 2000)),
  cover_media_id uuid references public.media (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or published_at is not null)
);
create index collections_cover_media_id_idx on public.collections (cover_media_id);

-- ── Works: catalogue metadata + the published snapshot ───────────────────────────────────
create table public.works (
  id uuid primary key default gen_random_uuid(),
  kind public.work_kind not null,
  status public.work_status not null default 'draft',
  slug text not null unique check (private.is_slug(slug)),
  lang public.content_lang not null,
  -- Links the Nepali and English versions of the same work.
  translation_group uuid,
  -- Published snapshot. Written by public.publish_work(); null until first publication.
  title text check (private.is_clean_text(title, 300)),
  subtitle text check (private.is_clean_text(subtitle, 300)),
  excerpt text check (private.is_clean_text(excerpt, 2000)),
  published_doc jsonb check (private.is_doc(published_doc)),
  published_version integer,
  search_tsv tsvector,
  word_count integer check (word_count >= 0),
  reading_minutes integer check (reading_minutes >= 0),
  published_at timestamptz,
  -- Live metadata (takes effect immediately).
  cover_media_id uuid references public.media (id) on delete set null,
  pdf_media_id uuid references public.media (id) on delete set null,
  pdf_download_allowed boolean not null default false,
  comments_enabled boolean not null default true,
  featured_rank smallint check (featured_rank between 1 and 100),
  scheduled_for timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint works_published_snapshot_complete check (
    status <> 'published' or (title is not null and published_doc is not null and published_at is not null)
  ),
  constraint works_scheduled_has_time check (status <> 'scheduled' or scheduled_for is not null)
);
create index works_public_listing_idx on public.works (published_at desc)
  where status = 'published' and deleted_at is null;
create index works_cover_media_id_idx on public.works (cover_media_id);
create index works_pdf_media_id_idx on public.works (pdf_media_id);
create index works_translation_group_idx on public.works (translation_group);
create index works_search_idx on public.works using gin (search_tsv);
create index works_title_trgm_idx on public.works using gin (title extensions.gin_trgm_ops);

create table public.work_drafts (
  work_id uuid primary key references public.works (id) on delete cascade,
  title text not null check (char_length(title) >= 1 and private.is_clean_text(title, 300)),
  subtitle text check (private.is_clean_text(subtitle, 300)),
  excerpt text check (private.is_clean_text(excerpt, 2000)),
  doc jsonb not null default '{"type":"doc","content":[]}'::jsonb check (private.is_doc(doc)),
  -- Optimistic concurrency for autosave (Phase 3).
  version integer not null default 1 check (version >= 1),
  updated_at timestamptz not null default now()
);

-- ── Sections: chapters of a story, chapter groups of a manga ─────────────────────────────
create table public.work_sections (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id) on delete cascade,
  position integer not null check (position >= 1),
  slug text not null check (private.is_slug(slug)),
  status public.publish_state not null default 'draft',
  title text check (private.is_clean_text(title, 300)),
  published_doc jsonb check (private.is_doc(published_doc)),
  reading_minutes integer check (reading_minutes >= 0),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint work_sections_position_key unique (work_id, position) deferrable initially deferred,
  constraint work_sections_slug_key unique (work_id, slug),
  constraint work_sections_published_complete check (
    status <> 'published' or (title is not null and published_at is not null)
  )
);

create table public.work_section_drafts (
  section_id uuid primary key references public.work_sections (id) on delete cascade,
  title text not null check (char_length(title) >= 1 and private.is_clean_text(title, 300)),
  doc jsonb not null default '{"type":"doc","content":[]}'::jsonb check (private.is_doc(doc)),
  version integer not null default 1 check (version >= 1),
  updated_at timestamptz not null default now()
);

-- ── Manga pages: ordered images inside a section ────────────────────────────────────────
-- Page order and images are live metadata of a section (see DATABASE.md §10, limitation L-2).
create table public.manga_pages (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.work_sections (id) on delete cascade,
  position integer not null check (position >= 1),
  media_id uuid not null references public.media (id) on delete restrict,
  alt_text_ne text check (private.is_clean_text(alt_text_ne, 1000)),
  alt_text_en text check (private.is_clean_text(alt_text_en, 1000)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint manga_pages_position_key unique (section_id, position) deferrable initially deferred
);
create index manga_pages_media_id_idx on public.manga_pages (media_id);

-- ── Collection membership ───────────────────────────────────────────────────────────────
create table public.collection_items (
  collection_id uuid not null references public.collections (id) on delete cascade,
  work_id uuid not null references public.works (id) on delete cascade,
  position integer not null check (position >= 1),
  primary key (collection_id, work_id),
  constraint collection_items_position_key unique (collection_id, position) deferrable initially deferred
);
create index collection_items_work_id_idx on public.collection_items (work_id);

-- ── Revisions: admin-only history of published and saved drafts ──────────────────────────
create table public.work_revisions (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id) on delete cascade,
  section_id uuid references public.work_sections (id) on delete cascade,
  title text,
  doc jsonb not null check (private.is_doc(doc)),
  reason text not null check (reason in ('publish', 'autosave', 'manual', 'restore')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index work_revisions_work_id_idx on public.work_revisions (work_id, created_at desc);
create index work_revisions_section_id_idx on public.work_revisions (section_id);
create index work_revisions_created_by_idx on public.work_revisions (created_by);

-- ── updated_at maintenance ──────────────────────────────────────────────────────────────
create trigger media_updated_at before update on public.media
  for each row execute function extensions.moddatetime(updated_at);
create trigger collections_updated_at before update on public.collections
  for each row execute function extensions.moddatetime(updated_at);
create trigger works_updated_at before update on public.works
  for each row execute function extensions.moddatetime(updated_at);
create trigger work_drafts_updated_at before update on public.work_drafts
  for each row execute function extensions.moddatetime(updated_at);
create trigger work_sections_updated_at before update on public.work_sections
  for each row execute function extensions.moddatetime(updated_at);
create trigger work_section_drafts_updated_at before update on public.work_section_drafts
  for each row execute function extensions.moddatetime(updated_at);
create trigger manga_pages_updated_at before update on public.manga_pages
  for each row execute function extensions.moddatetime(updated_at);

-- ── Visibility predicates (one definition of "public", reused by every policy) ───────────
create function private.is_work_public(p_work_id uuid)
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
  );
$$;

create function private.is_section_public(p_section_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.work_sections s
    where s.id = p_section_id and s.status = 'published' and private.is_work_public(s.work_id)
  );
$$;

create function private.is_collection_public(p_collection_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.collections c
    where c.id = p_collection_id and c.status = 'published' and c.published_at <= now()
  );
$$;

revoke all on function private.is_work_public(uuid), private.is_section_public(uuid),
  private.is_collection_public(uuid) from public, anon, authenticated;
grant execute on function private.is_work_public(uuid), private.is_section_public(uuid),
  private.is_collection_public(uuid) to anon, authenticated, service_role;

-- ── Privileges ──────────────────────────────────────────────────────────────────────────
alter table public.media enable row level security;
alter table public.collections enable row level security;
alter table public.works enable row level security;
alter table public.work_drafts enable row level security;
alter table public.work_sections enable row level security;
alter table public.work_section_drafts enable row level security;
alter table public.manga_pages enable row level security;
alter table public.collection_items enable row level security;
alter table public.work_revisions enable row level security;

revoke all on public.media, public.collections, public.works, public.work_drafts,
  public.work_sections, public.work_section_drafts, public.manga_pages,
  public.collection_items, public.work_revisions from anon, authenticated;

-- Readers (and anon) may only ever SELECT published material; RLS decides which rows.
grant select on public.media, public.collections, public.works, public.work_sections,
  public.manga_pages, public.collection_items to anon;
-- Authenticated covers both readers and the administrator; RLS restricts writes to the admin.
grant select, insert, update, delete on public.media, public.collections, public.works,
  public.work_drafts, public.work_sections, public.work_section_drafts, public.manga_pages,
  public.collection_items, public.work_revisions to authenticated;

-- ── Policies ────────────────────────────────────────────────────────────────────────────
-- One permissive policy per role and command (avoids the multiple-permissive-policies lint).

-- media
create policy "media: public files, or admin"
  on public.media for select to anon, authenticated
  using (public_path is not null or (select private.is_admin_aal2()));
create policy "media: admin inserts" on public.media for insert to authenticated
  with check ((select private.is_admin_aal2()));
create policy "media: admin updates" on public.media for update to authenticated
  using ((select private.is_admin_aal2())) with check ((select private.is_admin_aal2()));
create policy "media: admin deletes" on public.media for delete to authenticated
  using ((select private.is_admin_aal2()));

-- collections
create policy "collections: published, or admin"
  on public.collections for select to anon, authenticated
  using ((status = 'published' and published_at <= now()) or (select private.is_admin_aal2()));
create policy "collections: admin inserts" on public.collections for insert to authenticated
  with check ((select private.is_admin_aal2()));
create policy "collections: admin updates" on public.collections for update to authenticated
  using ((select private.is_admin_aal2())) with check ((select private.is_admin_aal2()));
create policy "collections: admin deletes" on public.collections for delete to authenticated
  using ((select private.is_admin_aal2()));

-- works
create policy "works: published, or admin"
  on public.works for select to anon, authenticated
  using (
    (status = 'published' and deleted_at is null and published_at <= now())
    or (select private.is_admin_aal2())
  );
create policy "works: admin inserts" on public.works for insert to authenticated
  with check ((select private.is_admin_aal2()));
create policy "works: admin updates" on public.works for update to authenticated
  using ((select private.is_admin_aal2())) with check ((select private.is_admin_aal2()));
create policy "works: admin deletes" on public.works for delete to authenticated
  using ((select private.is_admin_aal2()));

-- work_drafts: administrator only, every command
create policy "work_drafts: admin only" on public.work_drafts for all to authenticated
  using ((select private.is_admin_aal2())) with check ((select private.is_admin_aal2()));

-- work_sections
create policy "work_sections: published, or admin"
  on public.work_sections for select to anon, authenticated
  using (
    (status = 'published' and private.is_work_public(work_id))
    or (select private.is_admin_aal2())
  );
create policy "work_sections: admin inserts" on public.work_sections for insert to authenticated
  with check ((select private.is_admin_aal2()));
create policy "work_sections: admin updates" on public.work_sections for update to authenticated
  using ((select private.is_admin_aal2())) with check ((select private.is_admin_aal2()));
create policy "work_sections: admin deletes" on public.work_sections for delete to authenticated
  using ((select private.is_admin_aal2()));

-- work_section_drafts
create policy "work_section_drafts: admin only" on public.work_section_drafts
  for all to authenticated
  using ((select private.is_admin_aal2())) with check ((select private.is_admin_aal2()));

-- manga_pages
create policy "manga_pages: published, or admin"
  on public.manga_pages for select to anon, authenticated
  using (private.is_section_public(section_id) or (select private.is_admin_aal2()));
create policy "manga_pages: admin inserts" on public.manga_pages for insert to authenticated
  with check ((select private.is_admin_aal2()));
create policy "manga_pages: admin updates" on public.manga_pages for update to authenticated
  using ((select private.is_admin_aal2())) with check ((select private.is_admin_aal2()));
create policy "manga_pages: admin deletes" on public.manga_pages for delete to authenticated
  using ((select private.is_admin_aal2()));

-- collection_items: visible when both the collection and the work are public
create policy "collection_items: published, or admin"
  on public.collection_items for select to anon, authenticated
  using (
    (private.is_collection_public(collection_id) and private.is_work_public(work_id))
    or (select private.is_admin_aal2())
  );
create policy "collection_items: admin inserts" on public.collection_items
  for insert to authenticated with check ((select private.is_admin_aal2()));
create policy "collection_items: admin updates" on public.collection_items
  for update to authenticated
  using ((select private.is_admin_aal2())) with check ((select private.is_admin_aal2()));
create policy "collection_items: admin deletes" on public.collection_items
  for delete to authenticated using ((select private.is_admin_aal2()));

-- work_revisions
create policy "work_revisions: admin only" on public.work_revisions for all to authenticated
  using ((select private.is_admin_aal2())) with check ((select private.is_admin_aal2()));
