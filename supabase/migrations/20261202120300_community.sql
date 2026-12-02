-- Phase 2 · 4/7 · Community: comments (all held for moderation, ADR-018), reactions,
-- comment reports and public engagement counters.

-- ── Comments ────────────────────────────────────────────────────────────────────────────
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id) on delete cascade,
  section_id uuid references public.work_sections (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- One level of replies. If a parent is deleted, its replies become top-level comments
  -- (so deleting your own comment never deletes other readers' words).
  parent_id uuid references public.comments (id) on delete set null,
  -- Plain text only (rendered as text, never as HTML).
  body text not null check (char_length(btrim(body)) >= 1 and private.is_clean_text(body, 4000)),
  status public.comment_status not null default 'pending',
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  moderated_at timestamptz,
  moderated_by uuid references auth.users (id) on delete set null
);
create index comments_work_status_idx on public.comments (work_id, status, created_at);
create index comments_user_id_idx on public.comments (user_id, created_at desc);
create index comments_parent_id_idx on public.comments (parent_id);
create index comments_section_id_idx on public.comments (section_id);
create index comments_moderated_by_idx on public.comments (moderated_by);
create index comments_pending_idx on public.comments (created_at) where status = 'pending';

-- Readers and the moderation queue never trust client-supplied moderation fields.
-- SECURITY INVOKER on purpose: `current_user` is then the API role (anon/authenticated),
-- and the rate-limit count only sees rows the caller may see (their own).
create function private.comments_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and not private.is_admin_aal2() then
    new.user_id := auth.uid();
    new.status := 'pending';
    new.moderated_at := null;
    new.moderated_by := null;
    new.edited_at := null;
    new.created_at := now();
    -- ST-13: at most 10 comments per reader per minute.
    if (
      select count(*) from public.comments c
      where c.user_id = new.user_id and c.created_at > now() - interval '1 minute'
    ) >= 10 then
      raise exception 'Too many comments. Please wait a minute.' using errcode = 'PT429';
    end if;
  end if;

  if new.section_id is not null and not exists (
    select 1 from public.work_sections s where s.id = new.section_id and s.work_id = new.work_id
  ) then
    raise exception 'Section does not belong to this work.' using errcode = '23514';
  end if;

  if new.parent_id is not null and not exists (
    select 1 from public.comments p
    where p.id = new.parent_id and p.work_id = new.work_id
      and p.parent_id is null and p.status = 'approved'
  ) then
    raise exception 'Replies must answer an approved top-level comment on the same work.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create function private.comments_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and not private.is_admin_aal2() then
    -- Readers may change only the text of their own pending comment.
    if new.status is distinct from old.status
      or new.user_id is distinct from old.user_id
      or new.work_id is distinct from old.work_id
      or new.section_id is distinct from old.section_id
      -- (parent_id may only become null, when the parent was deleted: ON DELETE SET NULL)
      or (new.parent_id is distinct from old.parent_id and not (
            new.parent_id is null
            and not exists (select 1 from public.comments p where p.id = old.parent_id))) then
      raise exception 'Only the comment text can be changed.' using errcode = '42501';
    end if;
  end if;
  if new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  if new.status is distinct from old.status then
    new.moderated_at := now();
    new.moderated_by := auth.uid();
  end if;
  return new;
end;
$$;

revoke all on function private.comments_before_insert(), private.comments_before_update()
  from public, anon, authenticated;
grant execute on function private.comments_before_insert(), private.comments_before_update()
  to authenticated, service_role;

create trigger comments_before_insert before insert on public.comments
  for each row execute function private.comments_before_insert();
create trigger comments_before_update before update on public.comments
  for each row execute function private.comments_before_update();

create function private.can_comment_on(p_work_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_work_public(p_work_id)
    and exists (select 1 from public.works w where w.id = p_work_id and w.comments_enabled);
$$;
revoke all on function private.can_comment_on(uuid) from public, anon, authenticated;
grant execute on function private.can_comment_on(uuid) to authenticated, service_role;

alter table public.comments enable row level security;
revoke all on public.comments from anon, authenticated;
grant select (id, work_id, section_id, user_id, parent_id, body, status, created_at, edited_at)
  on public.comments to anon;
-- Not `moderated_by`: it would reveal the administrator's account id to every reader. Who
-- moderated is recorded in public.audit_log (actor_id).
grant select (id, work_id, section_id, user_id, parent_id, body, status, created_at, edited_at,
  moderated_at) on public.comments to authenticated;
-- No insert grant on user_id/status/moderation columns: readers cannot even name them.
grant insert (id, work_id, section_id, parent_id, body) on public.comments to authenticated;
-- `status` is updatable only so the administrator can moderate; the trigger and the
-- policy below stop readers from changing it.
grant update (body, status) on public.comments to authenticated;
grant delete on public.comments to authenticated;

create policy "comments: approved on public works, own, or admin"
  on public.comments for select to anon, authenticated
  using (
    (status = 'approved' and private.is_work_public(work_id))
    or user_id = (select auth.uid())
    or (select private.is_admin_aal2())
  );
create policy "comments: readers add pending comments to open works"
  on public.comments for insert to authenticated
  with check (
    (user_id = (select auth.uid()) and status = 'pending' and private.can_comment_on(work_id))
    or (select private.is_admin_aal2())
  );
-- After approval the author can no longer edit, so approved text never changes silently.
create policy "comments: edit own pending, or admin moderates"
  on public.comments for update to authenticated
  using ((user_id = (select auth.uid()) and status = 'pending') or (select private.is_admin_aal2()))
  with check ((user_id = (select auth.uid()) and status = 'pending') or (select private.is_admin_aal2()));
create policy "comments: delete own, or admin"
  on public.comments for delete to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin_aal2()));

-- Profiles are public only for readers with at least one approved, publicly visible comment.
create policy "profiles: public commenters, own, or admin"
  on public.profiles for select to anon, authenticated
  using (
    id = (select auth.uid())
    or (select private.is_admin_aal2())
    or exists (
      select 1 from public.comments c
      where c.user_id = profiles.id and c.status = 'approved' and private.is_work_public(c.work_id)
    )
  );

-- ── Reactions ───────────────────────────────────────────────────────────────────────────
create table public.reactions (
  work_id uuid not null references public.works (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind public.reaction_kind not null,
  created_at timestamptz not null default now(),
  primary key (work_id, user_id, kind)
);
create index reactions_user_id_idx on public.reactions (user_id, created_at desc);

create function private.reactions_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.user_id := auth.uid();
    new.created_at := now();
    if (
      select count(*) from public.reactions r
      where r.user_id = new.user_id and r.created_at > now() - interval '1 minute'
    ) >= 30 then
      raise exception 'Too many reactions. Please wait a minute.' using errcode = 'PT429';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.reactions_before_insert() from public, anon, authenticated;
grant execute on function private.reactions_before_insert() to authenticated, service_role;
create trigger reactions_before_insert before insert on public.reactions
  for each row execute function private.reactions_before_insert();

alter table public.reactions enable row level security;
revoke all on public.reactions from anon, authenticated;
-- Who reacted is private: readers see only their own rows; everyone sees totals in
-- public.work_engagement.
grant select on public.reactions to authenticated;
grant insert (work_id, kind) on public.reactions to authenticated;
grant delete on public.reactions to authenticated;

create policy "reactions: own, or admin" on public.reactions for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin_aal2()));
create policy "reactions: add own on public works" on public.reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_work_public(work_id));
create policy "reactions: remove own" on public.reactions for delete to authenticated
  using (user_id = (select auth.uid()));

-- ── Comment reports ─────────────────────────────────────────────────────────────────────
create table public.comment_reports (
  comment_id uuid not null references public.comments (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) >= 1 and private.is_clean_text(reason, 500)),
  created_at timestamptz not null default now(),
  primary key (comment_id, reporter_id)
);
create index comment_reports_reporter_id_idx on public.comment_reports (reporter_id);

alter table public.comment_reports enable row level security;
revoke all on public.comment_reports from anon, authenticated;
grant select, delete on public.comment_reports to authenticated;
grant insert (comment_id, reason) on public.comment_reports to authenticated;

create policy "comment_reports: own, or admin" on public.comment_reports
  for select to authenticated
  using (reporter_id = (select auth.uid()) or (select private.is_admin_aal2()));
create policy "comment_reports: report a visible approved comment"
  on public.comment_reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and exists (
      select 1 from public.comments c
      where c.id = comment_id and c.status = 'approved' and private.is_work_public(c.work_id)
    )
  );
create policy "comment_reports: admin resolves" on public.comment_reports
  for delete to authenticated using ((select private.is_admin_aal2()));

-- ── Engagement counters (public totals, no identities) ───────────────────────────────────
create table public.work_engagement (
  work_id uuid primary key references public.works (id) on delete cascade,
  loved integer not null default 0 check (loved >= 0),
  heartbreaking integer not null default 0 check (heartbreaking >= 0),
  thought_provoking integer not null default 0 check (thought_provoking >= 0),
  beautiful integer not null default 0 check (beautiful >= 0),
  emotional integer not null default 0 check (emotional >= 0),
  comments integer not null default 0 check (comments >= 0),
  updated_at timestamptz not null default now()
);

create function private.bump_engagement(
  p_work_id uuid, p_kind public.reaction_kind, p_comments integer, p_delta integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.work_engagement (work_id) values (p_work_id) on conflict (work_id) do nothing;
  update public.work_engagement set
    loved = loved + case when p_kind = 'loved' then p_delta else 0 end,
    heartbreaking = heartbreaking + case when p_kind = 'heartbreaking' then p_delta else 0 end,
    thought_provoking = thought_provoking + case when p_kind = 'thought_provoking' then p_delta else 0 end,
    beautiful = beautiful + case when p_kind = 'beautiful' then p_delta else 0 end,
    emotional = emotional + case when p_kind = 'emotional' then p_delta else 0 end,
    comments = comments + p_comments * p_delta,
    updated_at = now()
  where work_id = p_work_id;
end;
$$;

create function private.reactions_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.bump_engagement(new.work_id, new.kind, 0, 1);
  elsif tg_op = 'DELETE' then
    -- Skip when the work itself is being deleted (cascade).
    if exists (select 1 from public.works w where w.id = old.work_id) then
      perform private.bump_engagement(old.work_id, old.kind, 0, -1);
    end if;
  end if;
  return null;
end;
$$;

-- Counts approved comments only.
create function private.comments_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before integer := case when tg_op in ('UPDATE', 'DELETE') and old.status = 'approved' then 1 else 0 end;
  v_after integer := case when tg_op in ('INSERT', 'UPDATE') and new.status = 'approved' then 1 else 0 end;
  v_work uuid := case when tg_op = 'DELETE' then old.work_id else new.work_id end;
begin
  if v_after <> v_before and exists (select 1 from public.works w where w.id = v_work) then
    perform private.bump_engagement(v_work, null, 1, v_after - v_before);
  end if;
  return null;
end;
$$;

revoke all on function private.bump_engagement(uuid, public.reaction_kind, integer, integer),
  private.reactions_count(), private.comments_count() from public, anon, authenticated;

create trigger reactions_count after insert or delete on public.reactions
  for each row execute function private.reactions_count();
create trigger comments_count after insert or update of status or delete on public.comments
  for each row execute function private.comments_count();

alter table public.work_engagement enable row level security;
revoke all on public.work_engagement from anon, authenticated;
grant select on public.work_engagement to anon, authenticated;
create policy "work_engagement: public works, or admin"
  on public.work_engagement for select to anon, authenticated
  using (private.is_work_public(work_id) or (select private.is_admin_aal2()));
