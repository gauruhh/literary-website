-- Phase 5 (readers and community): post-moderated comments (ADR-018 revised by the owner on
-- 2026-12-10), database rate limits (OI-21, SR-08, ST-13) and deleting one's own account
-- (FR-13, owner decision 3). Forward-only; one transaction.
--
-- Nothing already stored is published: rows that are `pending` from the earlier policy stay
-- private (author and administrator only), and `hidden` and `spam` rows stay as they are.

-- ── 1. Rate limiter (OI-21) ───────────────────────────────────────────────────────────────
-- Counts *attempts that succeeded* in its own table, so deleting a comment and posting it
-- again cannot reset a limit (the old limits counted existing rows). Only definer functions
-- touch it: RLS on, no policies, no grants.
create table private.rate_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null check (action in ('comment', 'comment_edit', 'reaction')),
  created_at timestamptz not null default now()
);
create index rate_events_user_action_idx on private.rate_events (user_id, action, created_at desc);
alter table private.rate_events enable row level security;
revoke all on private.rate_events from public, anon, authenticated;

-- Records one attempt by the caller, or raises PT429 (HTTP 429) when a limit is reached.
create function private.take_rate(p_action text, p_per_minute integer, p_per_day integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_minute integer;
  v_day integer;
begin
  if v_user is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  -- One reader's writes are counted one at a time, so parallel requests cannot all pass.
  perform pg_advisory_xact_lock(hashtextextended('rate:' || v_user::text || ':' || p_action, 0));
  delete from private.rate_events
  where user_id = v_user and created_at < now() - interval '2 days';
  select count(*) filter (where e.created_at > now() - interval '1 minute'), count(*)
  into v_minute, v_day
  from private.rate_events e
  where e.user_id = v_user and e.action = p_action and e.created_at > now() - interval '1 day';
  if v_minute >= p_per_minute or v_day >= p_per_day then
    raise exception 'Too many requests. Please wait a little.' using errcode = 'PT429';
  end if;
  insert into private.rate_events (user_id, action) values (v_user, p_action);
end;
$$;
revoke all on function private.take_rate(text, integer, integer) from public, anon, authenticated;
grant execute on function private.take_rate(text, integer, integer) to authenticated;

-- ── 2. Who may comment ────────────────────────────────────────────────────────────────────
-- Email-verified readers only (FR-15). Hosted Auth refuses unconfirmed sign-ins anyway; this
-- also holds for a token obtained any other way.
create function private.is_email_confirmed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;
revoke all on function private.is_email_confirmed() from public, anon, authenticated;
grant execute on function private.is_email_confirmed() to authenticated;

-- Content rules beyond the column check (plain text, 1–4000 characters, NFC, no control
-- characters): at most two links, a common spam pattern.
create function private.check_comment_body(p_body text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if regexp_count(p_body, '(https?://|www\.)', 1, 'i') > 2 then
    raise exception 'A comment may contain at most two links.' using errcode = '23514';
  end if;
end;
$$;
revoke all on function private.check_comment_body(text) from public, anon, authenticated;
grant execute on function private.check_comment_body(text) to authenticated;

-- ── 3. Comments: post-moderation ──────────────────────────────────────────────────────────
-- SECURITY INVOKER on purpose (as before): `current_user` is the API role, and the duplicate
-- check sees only rows the caller may see (their own).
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

  if new.parent_id is not null and not exists (
    select 1 from public.comments p
    where p.id = new.parent_id and p.work_id = new.work_id
      and p.parent_id is null and p.status = 'approved'
  ) then
    raise exception 'Replies must answer a public top-level comment on the same work.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function private.comments_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and not private.is_admin_aal2()
    -- Deleting a comment detaches its replies (ON DELETE SET NULL), whoever wrote them and
    -- whatever their status: that change alone is always allowed.
    and not (
      new.parent_id is null and old.parent_id is not null
      and not exists (select 1 from public.comments p where p.id = old.parent_id)
      and (new.body, new.status, new.user_id, new.work_id, new.section_id)
        is not distinct from (old.body, old.status, old.user_id, old.work_id, old.section_id)
    ) then
    -- Readers change only the text of their own *public* comment (the policy below admits no
    -- other row). Hidden, spam and held comments cannot be edited, so editing can never make
    -- a moderated comment public again.
    if old.status <> 'approved'
      or new.status is distinct from old.status
      or new.user_id is distinct from old.user_id
      or new.work_id is distinct from old.work_id
      or new.section_id is distinct from old.section_id
      or new.parent_id is distinct from old.parent_id then
      raise exception 'Only the text of your own public comment can be changed.'
        using errcode = '42501';
    end if;
    if new.body is distinct from old.body then
      perform private.check_comment_body(new.body);
      -- 10 edits a minute, 100 a day.
      perform private.take_rate('comment_edit', 10, 100);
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

drop policy "comments: readers add pending comments to open works" on public.comments;
create policy "comments: readers add public comments to open works"
  on public.comments for insert to authenticated
  with check (
    (user_id = (select auth.uid()) and status = 'approved' and private.can_comment_on(work_id))
    or (select private.is_admin_aal2())
  );

drop policy "comments: edit own pending, or admin moderates" on public.comments;
-- Post-moderation: the author edits their own public comment (an "Edited" mark is shown from
-- `edited_at`); the administrator moderates every row.
create policy "comments: edit own public, or admin moderates"
  on public.comments for update to authenticated
  using ((user_id = (select auth.uid()) and status = 'approved') or (select private.is_admin_aal2()))
  with check (
    (user_id = (select auth.uid()) and status = 'approved') or (select private.is_admin_aal2())
  );

-- Removing another reader's comment is a moderation action: audited like status changes.
create function private.audit_comment_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Not when the work itself is being deleted (its purge is audited once, as a work).
  if old.user_id is distinct from auth.uid() and private.is_admin_aal2()
    and exists (select 1 from public.works w where w.id = old.work_id) then
    perform private.audit('comment.removed', 'comments', old.id,
      jsonb_build_object('status', old.status, 'work_id', old.work_id));
  end if;
  return null;
end;
$$;
revoke all on function private.audit_comment_removal() from public, anon, authenticated;
create trigger comments_removal_audit after delete on public.comments
  for each row execute function private.audit_comment_removal();

-- ── 4. Reactions: the shared limiter (30 a minute as before, 300 a day) ───────────────────
create or replace function private.reactions_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.user_id := auth.uid();
    new.created_at := now();
    perform private.take_rate('reaction', 30, 300);
  end if;
  return new;
end;
$$;

-- ── 5. Deleting one's own account (FR-13, owner decision 3) ───────────────────────────────
-- Deletes only the caller's own auth user (never a parameter). The cascade removes the
-- profile, settings, comments, reactions, reports, rate events and sessions. Refused for
-- administrators, and refused unless the session comes from a password sign-in in the last
-- five minutes: the application re-authenticates with the password first, so a stolen older
-- token alone cannot delete an account.
create function private.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  if exists (select 1 from public.user_roles r where r.user_id = v_user) then
    raise exception 'Administrator accounts cannot be deleted here.' using errcode = '42501';
  end if;
  if not exists (
    select 1
    from jsonb_array_elements(
      case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr'
           else '[]'::jsonb end) as e(entry)
    where e.entry ->> 'method' = 'password'
      and (e.entry ->> 'timestamp') ~ '^\d{1,12}$'
      and (e.entry ->> 'timestamp')::bigint >= extract(epoch from now())::bigint - 300
  ) then
    raise exception 'Sign in again with your password to delete the account.'
      using errcode = '42501';
  end if;
  delete from auth.users where id = v_user;
end;
$$;
revoke all on function private.delete_own_account() from public, anon, authenticated;
grant execute on function private.delete_own_account() to authenticated;

create function public.delete_own_account()
returns void
language sql
security invoker
set search_path = ''
as $$ select private.delete_own_account(); $$;
revoke all on function public.delete_own_account() from public, anon, authenticated;
grant execute on function public.delete_own_account() to authenticated;
