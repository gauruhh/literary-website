-- Migration 27 · The age a reader declared, and what stays of a conversation when a comment goes
-- (owner, 2026-12-30, decisions 12, 16 and 18). Prepared for the owner's review; applied only by
-- the owner, after migration 26.
--
--   * Whoever registers ticks that they are 13 or older. From now on that declaration and its time
--     are kept with the account. No birthday and no date of birth, and nothing is checked against
--     anything. ACCOUNTS THAT EXIST ALREADY GET NO RECORD: they never made this declaration here.
--   * A reader who deletes their comment, or their account, no longer leaves other readers' replies
--     without a place: a neutral line stands where the comment was, as long as a reply is there. It
--     has a number of its own, the work and the time that orders the list; no name, no words, no
--     account, and not the number the comment had.
--   * A comment the administrator removes takes its replies with it, whoever wrote them.
--
-- NO EXISTING ROW IS CHANGED.
--
-- Forward-only. Recovery: recreate private.handle_new_user (migration 2), private.
-- comments_before_insert (migration 13) and the two comment_placeholders functions (migration 24),
-- drop the trigger "A_comments_gone", the column comments.gap_id and the table.

-- ── 1. The declared age ───────────────────────────────────────────────────────────────────
alter table public.profile_settings
  add column age_declared smallint check (age_declared between 13 and 21),
  add column age_declared_at timestamptz,
  add constraint profile_settings_age_check check ((age_declared is null) = (age_declared_at is null));
comment on column public.profile_settings.age_declared is
  'The lowest age the reader confirmed when registering ("13 or older"); a declaration, not verified. Null: registered before this was kept.';

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Sign-up metadata is user-supplied: drop unsafe characters rather than reject the sign-up.
  v_name text := btrim(left(btrim(regexp_replace(
    normalize(coalesce(new.raw_user_meta_data ->> 'display_name', ''), nfc),
    private.display_name_unsafe_chars(), '', 'g')), 60));
  -- What the box beside "Create account" said. The time is the database's own.
  v_age smallint := case when new.raw_user_meta_data ->> 'age_declared' ~ '^(1[3-9]|2[01])$'
                         then (new.raw_user_meta_data ->> 'age_declared')::smallint end;
begin
  if v_name = '' then
    v_name := 'Reader';
  end if;
  insert into public.profiles (id, display_name) values (new.id, v_name);
  insert into public.profile_settings (user_id, age_declared, age_declared_at)
  values (new.id, v_age, case when v_age is not null then now() end);
  return new;
end;
$$;

-- ── 2. Where a comment was ────────────────────────────────────────────────────────────────
create table private.comment_gaps (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id) on delete cascade,
  -- The time of the comment that was there: only for its place in the list, never shown.
  created_at timestamptz not null
);
create index comment_gaps_work_idx on private.comment_gaps (work_id, created_at desc);
alter table private.comment_gaps enable row level security;
revoke all on private.comment_gaps from public, anon, authenticated;

-- Not readable or writable by anybody through the API (no grant).
alter table public.comments add column gap_id uuid references private.comment_gaps (id) on delete set null;
create index comments_gap_idx on public.comments (gap_id) where gap_id is not null;

create function private.comments_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gap uuid;
begin
  -- The last reply under such a line is gone: so is the line.
  if old.gap_id is not null
    and not exists (select 1 from public.comments c where c.gap_id = old.gap_id) then
    delete from private.comment_gaps g where g.id = old.gap_id;
  end if;
  -- Nothing to keep when the work itself is being deleted: the rest follows.
  if exists (select 1 from public.comments c where c.parent_id = old.id)
    and exists (select 1 from public.works w where w.id = old.work_id) then
    if old.user_id is distinct from auth.uid() and coalesce(private.is_admin_aal2(), false) then
      -- Removed by the administrator, whichever way: the replies go with it.
      delete from public.comments c where c.parent_id = old.id;
    else
      insert into private.comment_gaps (work_id, created_at) values (old.work_id, old.created_at)
      returning id into v_gap;
      update public.comments c set parent_id = null, gap_id = v_gap where c.parent_id = old.id;
    end if;
  end if;
  return null;
end;
$$;
-- The name matters: triggers of one event run in the order of their names, and this one has to come
-- before the foreign key's own ("RI_ConstraintTrigger_…"), which empties parent_id. Being an AFTER
-- trigger, it sees only replies that outlive the whole deletion: with an account go its own replies,
-- with a work go all.
create trigger "A_comments_gone" after delete on public.comments
  for each row execute function private.comments_gone();

-- As in migration 13; a reply that lost its comment is still a reply and cannot be answered.
create or replace function private.comments_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and not private.is_admin_aal2() then
    if not private.is_email_confirmed() then
      raise exception 'Confirm your email address before commenting.' using errcode = '42501';
    end if;
    new.user_id := auth.uid();
    -- Post-moderation (ADR-018 revised 2026-12-10): public once these checks pass.
    new.status := 'approved';
    new.moderated_at := null;
    new.moderated_by := null;
    new.edited_at := null;
    new.created_at := now();
    perform private.check_comment_body(new.body);
    if exists (
      select 1 from public.comments c
      where c.user_id = new.user_id and c.body = new.body
        and c.created_at > now() - interval '1 day'
    ) then
      raise exception 'You have already posted this comment.' using errcode = '23514';
    end if;
    -- ST-13: 5 comments a minute, 50 a day.
    perform private.take_rate('comment', 5, 50);
  end if;

  if new.section_id is not null and not exists (
    select 1 from public.work_sections s where s.id = new.section_id and s.work_id = new.work_id
  ) then
    raise exception 'Section does not belong to this work.' using errcode = '23514';
  end if;

  if new.parent_id is not null and (private.has_gap(new.parent_id) or not exists (
    select 1 from public.comments p
    where p.id = new.parent_id and p.work_id = new.work_id
      and p.parent_id is null and p.status = 'approved'
  )) then
    raise exception 'Replies must answer a public top-level comment on the same work.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
-- Asked with the owner's rights: readers cannot read gap_id.
create function private.has_gap(p_comment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select exists (select 1 from public.comments c where c.id = p_comment_id and c.gap_id is not null); $$;

-- ── 3. The places a reader sees ───────────────────────────────────────────────────────────
-- Hidden for a review (`replies` is null), or gone with replies still there (`replies` names those
-- that can be seen now). Never words or a name, and nothing where no reply is left to be seen.
drop function public.comment_placeholders(uuid);
drop function private.comment_placeholders(uuid);
create function private.comment_placeholders(p_work_id uuid)
returns table (id uuid, parent_id uuid, created_at timestamptz, replies uuid[])
language sql
stable
security definer
set search_path = ''
as $$
  (select c.id, coalesce(c.parent_id, c.gap_id), c.created_at, null::uuid[] from public.comments c
   where c.work_id = p_work_id and c.status = 'hidden' and c.review_since is not null
     and private.can_read_work(p_work_id)
   order by c.created_at desc limit 100)
  union all
  (select g.id, null::uuid, g.created_at, r.ids
   from private.comment_gaps g
   cross join lateral (
     select array_agg(c.id order by c.created_at) as ids from public.comments c
     where c.gap_id = g.id and (c.status = 'approved' or (c.status = 'hidden' and c.review_since is not null))
   ) r
   where g.work_id = p_work_id and r.ids is not null and private.can_read_work(p_work_id)
   order by g.created_at desc limit 300);
$$;
create function public.comment_placeholders(p_work_id uuid)
returns table (id uuid, parent_id uuid, created_at timestamptz, replies uuid[])
language sql stable security invoker set search_path = ''
as $$ select * from private.comment_placeholders(p_work_id); $$;

revoke all on function private.comments_gone(), private.has_gap(uuid),
  private.comment_placeholders(uuid), public.comment_placeholders(uuid) from public, anon, authenticated;
grant execute on function private.has_gap(uuid) to authenticated, service_role;
grant execute on function private.comment_placeholders(uuid), public.comment_placeholders(uuid)
  to anon, authenticated;
