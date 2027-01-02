-- Migration 24 · Moderation: reports with a category, automatic flags, temporary hiding, the five
-- levels, appeals and anonymous case records (owner, 2026-12-28; design
-- docs/plans/four-batches-design.md, section 5). Prepared for the owner's review; applied only by
-- the owner, after migration 23.
--
--   * Reports and flags never restrict anybody. Only the administrator decides about an account.
--   * A restriction ends by comparing the time, so nothing has to run for it to end.
--   * It is checked in the database, before everything else a reader writes, so an open session or a
--     direct request meets the same rule. Reading public works, notices, appeals, a copy of the data,
--     deleting one's own comments or account and signing out always stay possible.
--   * Who reported something is never readable by anyone but the administrator.
--
-- Existing reports stay and count as category "other" with their text.
--
-- Forward-only. Recovery: recreate private.require_part, private.reader_may_take_part and
-- private.comments_before_update from migrations 22 and 13, drop the triggers named below.

-- ── 1. Reports ────────────────────────────────────────────────────────────────────────────
alter table public.comment_reports
  add column category text not null default 'other' check (category in (
    'spam', 'harassment', 'hate', 'threats', 'sexual', 'privacy', 'impersonation', 'spoilers', 'other')),
  -- "This is urgent": somebody is in danger or exposed.
  add column serious boolean not null default false,
  -- The words as they were when reported: a comment can be edited afterwards.
  add column seen_text text,
  add column outcome text check (outcome in ('upheld', 'dismissed')),
  add column resolved_at timestamptz,
  alter column reason drop not null,
  add constraint comment_reports_other_check check (category <> 'other' or reason is not null),
  add constraint comment_reports_resolved_check check ((outcome is null) = (resolved_at is null));
create index comment_reports_open_idx on public.comment_reports (created_at) where outcome is null;

-- A reader sees what they sent; the kept words and the outcome are read through the functions below.
revoke all on public.comment_reports from authenticated;
grant select (comment_id, reporter_id, category, serious, reason, created_at)
  on public.comment_reports to authenticated;
grant insert (comment_id, category, serious, reason) on public.comment_reports to authenticated;
-- Only while the older Author Studio page is in use; its place is private.moderate_comment.
grant delete on public.comment_reports to authenticated;

alter table public.comments
  -- Hidden for now because of a serious report: everyone sees that there is something.
  add column review_since timestamptz,
  -- Looked at by the administrator and left as it is; a report does not hide the same words again.
  add column cleared_at timestamptz,
  add constraint comments_review_check check (review_since is null or status = 'hidden');

-- Who reported whom and when, for two days: the thresholds must also hold when a comment is gone.
create table private.report_events (
  about uuid not null references public.profiles (id) on delete cascade,
  reporter uuid not null references public.profiles (id) on delete cascade,
  hid boolean not null default false,
  created_at timestamptz not null default now()
);
create index report_events_about_idx on private.report_events (about, created_at);
create index report_events_reporter_idx on private.report_events (reporter, created_at);
-- Attempts to comment, refused ones included: a fingerprint of the words, kept for a day.
create table private.comment_attempts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  words bytea not null,
  created_at timestamptz not null default now()
);
create index comment_attempts_user_idx on private.comment_attempts (user_id, created_at);

-- ── 2. Flags: something for the administrator to look at, once per kind until closed ──────
create table private.moderation_flags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in (
    'three_reporters', 'fast_comments', 'same_comments', 'many_reports', 'serious_report')),
  -- A serious report is about one comment; the others are about an account.
  comment_id uuid,
  times integer not null default 1,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index moderation_flags_open_idx on private.moderation_flags
  (user_id, kind, comment_id) nulls not distinct where closed_at is null;

create table private.moderation_evidence (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  comment_id uuid not null,
  work_id uuid references public.works (id) on delete set null,
  body text not null,
  written_at timestamptz not null,
  -- removed, hidden, spam: by the administrator; withdrawn: by its author while it was reported.
  what text not null check (what in ('removed', 'hidden', 'spam', 'withdrawn')),
  reports jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index moderation_evidence_user_idx on private.moderation_evidence (user_id, created_at desc);
create index moderation_evidence_work_idx on private.moderation_evidence (work_id);

alter table private.report_events enable row level security;
alter table private.comment_attempts enable row level security;
alter table private.moderation_flags enable row level security;
alter table private.moderation_evidence enable row level security;
revoke all on private.report_events, private.comment_attempts, private.moderation_flags,
  private.moderation_evidence from public, anon, authenticated;

create function private.raise_flag(p_user_id uuid, p_kind text, p_comment_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.moderation_flags as f (user_id, kind, comment_id)
  values (p_user_id, p_kind, p_comment_id)
  on conflict (user_id, kind, comment_id) where closed_at is null
    do update set last_at = now(), times = f.times + 1;
$$;

-- From when on events count: the window, or the last time a flag of this kind was closed, so the
-- same incident is not raised again.
create function private.flag_since(p_user_id uuid, p_kind text, p_window interval)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(now() - p_window, (
    select max(f.closed_at) from private.moderation_flags f
    where f.user_id = p_user_id and f.kind = p_kind));
$$;

create function private.note_comment_attempt(p_user_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_words bytea := extensions.digest(lower(regexp_replace(btrim(p_body), '\s+', ' ', 'g')), 'sha256');
begin
  if exists (select 1 from public.user_roles r where r.user_id = p_user_id) then
    return;
  end if;
  delete from private.comment_attempts a
  where a.user_id = p_user_id and a.created_at < now() - interval '1 day';
  if (select count(*) from private.comment_attempts a
      where a.user_id = p_user_id and a.created_at > now() - interval '1 minute') >= 60 then
    return;
  end if;
  insert into private.comment_attempts (user_id, words) values (p_user_id, v_words);
  if (select count(*) from private.comment_attempts a where a.user_id = p_user_id
      and a.created_at > private.flag_since(p_user_id, 'fast_comments', interval '1 minute')) >= 10 then
    perform private.raise_flag(p_user_id, 'fast_comments', null);
  end if;
  if (select count(*) from private.comment_attempts a where a.user_id = p_user_id and a.words = v_words
      and a.created_at > private.flag_since(p_user_id, 'same_comments', interval '5 minutes')) >= 3 then
    perform private.raise_flag(p_user_id, 'same_comments', null);
  end if;
end;
$$;

create function private.comments_attempt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.note_comment_attempt(new.user_id, new.body);
  return null;
end;
$$;
create trigger comments_attempt after insert on public.comments
  for each row execute function private.comments_attempt();

-- A refused comment leaves no row, so the site says so itself; only about the caller.
create function private.refused_comment(p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and char_length(coalesce(p_body, '')) between 1 and 4000 then
    perform private.note_comment_attempt(auth.uid(), p_body);
  end if;
end;
$$;

-- ── 3. Decisions about an account ─────────────────────────────────────────────────────────
--   1 a warning · 2 no comments for 24 hours · 3 no comments for 7 days
--   4 suspended for 30 days · 5 suspended without an end
create table public.account_decisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  level smallint not null check (level between 1 and 5),
  category text not null check (category in (
    'spam', 'harassment', 'hate', 'threats', 'sexual', 'privacy', 'impersonation', 'spoilers', 'other')),
  -- Written for the reader and shown to them.
  reason text not null check (char_length(btrim(reason)) >= 1 and private.is_clean_text(reason, 1000)),
  made_at timestamptz not null default now(),
  ends_at timestamptz,
  -- Over before its time: ended early, or taken back as wrong.
  over_at timestamptz,
  over_how text check (over_how in ('ended_early', 'reversed', 'replaced')),
  -- The reader has been told that its time is over.
  told_at timestamptz,
  constraint account_decisions_end_check check ((ends_at is not null) = (level in (2, 3, 4))),
  constraint account_decisions_over_check check ((over_at is null) = (over_how is null))
);
create index account_decisions_user_idx on public.account_decisions (user_id, made_at desc);
create index account_decisions_end_idx on public.account_decisions (ends_at)
  where told_at is null and over_at is null;

-- One appeal per decision.
create table public.appeals (
  decision_id uuid primary key references public.account_decisions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) >= 1 and private.is_clean_text(body, 2000)),
  created_at timestamptz not null default now(),
  outcome text check (outcome in ('upheld', 'reduced', 'overturned')),
  -- What the reader is told with the outcome.
  answer text check (char_length(btrim(answer)) >= 1 and private.is_clean_text(answer, 2000)),
  answered_at timestamptz,
  reopened_at timestamptz,
  constraint appeals_answered_check check ((outcome is null) = (answered_at is null))
);
create index appeals_user_idx on public.appeals (user_id);
create index appeals_open_idx on public.appeals (created_at) where outcome is null;

alter table public.account_decisions enable row level security;
alter table public.appeals enable row level security;
revoke all on public.account_decisions, public.appeals from anon, authenticated;
grant select (id, user_id, level, category, reason, made_at, ends_at, over_at, over_how)
  on public.account_decisions to authenticated;
grant select on public.appeals to authenticated;
create policy "account_decisions: own" on public.account_decisions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "appeals: own" on public.appeals for select to authenticated
  using (user_id = (select auth.uid()));

-- What happened to a decision, for the administrator.
create table private.decision_events (
  id bigint generated always as identity primary key,
  decision_id uuid not null references public.account_decisions (id) on delete cascade,
  at timestamptz not null default now(),
  what text not null check (what in (
    'made', 'reduced', 'ended_early', 'reversed', 'replaced', 'time_over', 'appealed',
    'upheld', 'overturned', 'reopened')),
  level smallint,
  note text check (char_length(note) <= 2000)
);
create index decision_events_decision_idx on private.decision_events (decision_id);

-- Kept for 90 days after an account is deleted: what kind of case it was, and nothing about whom,
-- where, or on which day. Read only while it has not expired.
create table private.moderation_archive (
  id bigint generated always as identity primary key,
  category text not null,
  level smallint not null,
  how text not null check (how in ('time_over', 'ended_early', 'reversed', 'replaced', 'stood')),
  appeal text check (appeal in ('upheld', 'reduced', 'overturned')),
  month date not null check (extract(day from month) = 1),
  expires_at timestamptz not null default now() + interval '90 days'
);
alter table private.decision_events enable row level security;
alter table private.moderation_archive enable row level security;
revoke all on private.decision_events, private.moderation_archive from public, anon, authenticated;

create function private.level_end(p_level integer, p_from timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select case p_level when 2 then p_from + interval '24 hours' when 3 then p_from + interval '168 hours'
                      when 4 then p_from + interval '720 hours' end;
$$;

-- The restriction that holds now (2 to 5), or null.
create function private.restriction(p_user_id uuid)
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select max(d.level) from public.account_decisions d
  where d.user_id = p_user_id and d.level >= 2 and d.over_at is null
    and (d.ends_at is null or d.ends_at > now());
$$;

create or replace function private.reader_may_take_part(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.terms_due(p_user_id) is null and coalesce(private.restriction(p_user_id), 0) < 4; $$;

-- 403: the account is suspended; 423: comments are paused; 428: the Terms are waiting. Reporting
-- something does not wait for the Terms.
create or replace function private.require_part(p_what text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_level smallint := private.restriction(auth.uid());
begin
  if v_level >= 4 then
    raise exception 'This account is suspended.' using errcode = 'PT403';
  elsif v_level >= 2 and p_what = 'comment' then
    raise exception 'Comments are paused for this account.' using errcode = 'PT423';
  end if;
  if p_what <> 'report' and private.terms_due(auth.uid()) is not null then
    raise exception 'The updated Terms of Use are waiting to be accepted.' using errcode = 'PT428';
  end if;
end;
$$;

drop function public.reader_state();
drop function private.reader_state();
create function private.reader_state()
returns table (unread integer, terms text, restriction smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select private.unread_notifications(), private.terms_due(auth.uid()), private.restriction(auth.uid())
  where auth.uid() is not null;
$$;

-- ── 4. A report arrives ───────────────────────────────────────────────────────────────────
alter table private.rate_events drop constraint rate_events_action_check;
alter table private.rate_events add constraint rate_events_action_check
  check (action in ('comment', 'comment_edit', 'reaction', 'work_key', 'report'));

create trigger comment_reports_0_allowed before insert on public.comment_reports
  for each row execute function private.part_allowed('report');

create function private.comment_reports_before()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid;
begin
  select c.user_id, c.body into v_author, new.seen_text from public.comments c where c.id = new.comment_id;
  if v_author = auth.uid() then
    raise exception 'This is your own comment.' using errcode = '42501';
  end if;
  new.outcome := null;
  new.resolved_at := null;
  if auth.uid() is not null then
    new.created_at := now();
    if not exists (select 1 from public.user_roles r where r.user_id = auth.uid()) then
      perform private.take_rate('report', 5, 30);
    end if;
  end if;
  return new;
end;
$$;
create trigger comment_reports_before before insert on public.comment_reports
  for each row execute function private.comment_reports_before();

-- Counts, raises the flags, and hides a comment for now when a serious report can be trusted that
-- far. Nothing here touches an account.
create function private.comment_reports_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.comments;
  v_hide boolean;
begin
  select * into c from public.comments x where x.id = new.comment_id;
  delete from private.report_events e where e.created_at < now() - interval '2 days';
  -- One report about an account at a time.
  perform pg_advisory_xact_lock(hashtextextended('reported:' || c.user_id::text, 0));
  -- The administrator's own comments are neither flagged nor hidden.
  if exists (select 1 from public.user_roles r where r.user_id = c.user_id) then
    return null;
  end if;
  v_hide := new.serious and new.category not in ('spam', 'impersonation', 'spoilers')
    and c.status = 'approved' and c.cleared_at is null
    -- Not by an account made for it,
    and exists (select 1 from public.profiles p
                where p.id = new.reporter_id and p.created_at < now() - interval '1 day')
    -- not by somebody whose urgent reports were twice found to be wrong lately,
    and (select count(*) from public.comment_reports r
         where r.reporter_id = new.reporter_id and r.serious and r.outcome = 'dismissed'
           and r.resolved_at > now() - interval '90 days') < 2
    -- and nobody hides more than three comments a day.
    and (select count(*) from private.report_events e
         where e.reporter = new.reporter_id and e.hid and e.created_at > now() - interval '1 day') < 3;
  insert into private.report_events (about, reporter, hid) values (c.user_id, new.reporter_id, v_hide);
  if v_hide then
    update public.comments x set status = 'hidden', review_since = now() where x.id = c.id;
  end if;

  if new.serious or new.category in ('threats', 'privacy') then
    perform private.raise_flag(c.user_id, 'serious_report', c.id);
  end if;
  if (select count(distinct e.reporter) from private.report_events e where e.about = c.user_id
      and e.created_at > private.flag_since(c.user_id, 'three_reporters', interval '24 hours')) >= 3 then
    perform private.raise_flag(c.user_id, 'three_reporters', null);
  end if;
  if (select count(*) from private.report_events e where e.reporter = new.reporter_id
      and e.created_at > private.flag_since(new.reporter_id, 'many_reports', interval '24 hours')) >= 10 then
    perform private.raise_flag(new.reporter_id, 'many_reports', null);
  end if;
  return null;
end;
$$;
create trigger comment_reports_after after insert on public.comment_reports
  for each row execute function private.comment_reports_after();

-- As in migration 13, with: other words need a new look, and hiding for now is nobody's decision.
create or replace function private.comments_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and not private.is_admin_aal2()
    and not (
      new.parent_id is null and old.parent_id is not null
      and not exists (select 1 from public.comments p where p.id = old.parent_id)
      and (new.body, new.status, new.user_id, new.work_id, new.section_id)
        is not distinct from (old.body, old.status, old.user_id, old.work_id, old.section_id)
    ) then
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
    new.cleared_at := null;
  end if;
  if new.status is distinct from old.status then
    new.moderated_at := now();
    new.moderated_by := case when new.review_since is not null and old.review_since is null
                             then null else auth.uid() end;
    if new.status <> 'hidden' then
      new.review_since := null;
    end if;
  end if;
  return new;
end;
$$;

-- As in migration 6, but a report that hides a comment is not recorded as the reporter's act.
create or replace function private.audit_comment_moderation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if new.review_since is not null and old.review_since is null then
      insert into public.audit_log (actor_id, action, entity, entity_id, meta)
      values (null, 'comment.hidden_for_review', 'comments', new.id, '{}'::jsonb);
    else
      perform private.audit('comment.moderated', 'comments', new.id,
        jsonb_build_object('from', old.status, 'to', new.status));
    end if;
  end if;
  return null;
end;
$$;

-- Where a comment is hidden for now: its number, what it answers and when; never its words or name.
create function private.comment_placeholders(p_work_id uuid)
returns table (id uuid, parent_id uuid, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.parent_id, c.created_at from public.comments c
  where c.work_id = p_work_id and c.status = 'hidden' and c.review_since is not null
    and private.can_read_work(p_work_id)
  order by c.created_at desc limit 100;
$$;

-- What a comment said and what was reported about it, kept for the case (never about oneself after
-- the account is gone: the rows go with it).
create function private.keep_evidence(p_comment_id uuid, p_what text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.moderation_evidence (user_id, comment_id, work_id, body, written_at, what, reports)
  select c.user_id, c.id, c.work_id, c.body, c.created_at, p_what, coalesce((
    select jsonb_agg(jsonb_build_object('category', r.category, 'serious', r.serious, 'at', r.created_at,
                     'words', case when r.seen_text is distinct from c.body then r.seen_text end)
                     order by r.created_at)
    from public.comment_reports r where r.comment_id = c.id), '[]'::jsonb)
  from public.comments c
  where c.id = p_comment_id and exists (select 1 from public.profiles p where p.id = c.user_id);
$$;

-- A reader who deletes their own reported comment does not delete the case.
create function private.comments_before_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.user_id = auth.uid() and exists (
    select 1 from public.comment_reports r where r.comment_id = old.id and r.outcome is null) then
    perform private.keep_evidence(old.id, 'withdrawn');
  end if;
  return old;
end;
$$;
create trigger comments_before_delete before delete on public.comments
  for each row execute function private.comments_before_delete();

-- ── 5. The administrator decides about a comment ──────────────────────────────────────────
-- keep: nothing wrong, visible (again) · hide, spam: gone for readers without a sign, restorable
-- remove: gone for good, with its replies. Each closes the reports and tells those who reported
-- whether something was done; never what was decided about an account.
create function private.moderate_comment(p_comment_id uuid, p_action text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.comments;
  v_outcome text := case when p_action = 'keep' then 'dismissed' else 'upheld' end;
begin
  perform private.require_admin_aal2();
  if p_action not in ('keep', 'hide', 'spam', 'remove') then
    raise exception 'Unknown action.' using errcode = '22023';
  end if;
  select * into c from public.comments x where x.id = p_comment_id for update;
  if not found then
    raise exception 'This comment no longer exists.' using errcode = 'P0002';
  end if;

  insert into public.notifications (user_id, kind, detail)
  select r.reporter_id, 'report_reviewed', jsonb_build_object('acted', p_action <> 'keep')
  from public.comment_reports r where r.comment_id = c.id and r.outcome is null;
  update public.comment_reports r set outcome = v_outcome, resolved_at = now()
  where r.comment_id = c.id and r.outcome is null;
  update private.moderation_flags f set closed_at = now()
  where f.comment_id = c.id and f.closed_at is null;

  if p_action = 'keep' then
    update public.comments x
    set status = 'approved', review_since = null, cleared_at = now() where x.id = c.id;
  elsif p_action = 'remove' then
    if c.user_id is distinct from auth.uid() then
      perform private.keep_evidence(c.id, 'removed');
    end if;
    delete from public.comments x where x.parent_id = c.id;
    delete from public.comments x where x.id = c.id;
  else
    perform private.keep_evidence(c.id, case p_action when 'hide' then 'hidden' else 'spam' end);
    update public.comments x
    set status = (case p_action when 'hide' then 'hidden' else 'spam' end)::public.comment_status,
        review_since = null, moderated_by = auth.uid(), moderated_at = now()
    where x.id = c.id;
  end if;
  return c.work_id;
end;
$$;

create function private.close_flag(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  update private.moderation_flags f set closed_at = now() where f.id = p_id and f.closed_at is null;
  perform private.audit('moderation.flag_closed', 'moderation_flags', p_id, '{}'::jsonb);
end;
$$;

-- ── 6. The administrator decides about an account ─────────────────────────────────────────
-- The plain facts a notice or an email needs; the reason is read from the decision itself.
create function private.decision_facts(p_id uuid, p_how text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object('id', d.id, 'level', d.level, 'ends', d.ends_at, 'how', p_how))
  from public.account_decisions d where d.id = p_id;
$$;

create function private.decide_account(p_user_id uuid, p_level integer, p_category text, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_admin_aal2();
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'This account no longer exists.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.user_roles r where r.user_id = p_user_id) then
    raise exception 'The administrator''s own account cannot be restricted.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('decide:' || p_user_id::text, 0));
  -- The same decision pressed twice is one.
  select d.id into v_id from public.account_decisions d
  where d.user_id = p_user_id and d.level = p_level and d.category = p_category and d.reason = p_reason
    and d.over_at is null and d.made_at > now() - interval '1 minute';
  if found then
    return v_id;
  end if;
  insert into public.account_decisions (user_id, level, category, reason, ends_at)
  values (p_user_id, p_level, p_category, p_reason, private.level_end(p_level, now()))
  returning id into v_id;
  insert into private.decision_events (decision_id, what, level) values (v_id, 'made', p_level);
  -- One restriction at a time: a new one takes the place of what still holds.
  if p_level >= 2 then
    with old as (
      update public.account_decisions d set over_at = now(), over_how = 'replaced', told_at = now()
      where d.user_id = p_user_id and d.id <> v_id and d.level >= 2 and d.over_at is null
        and (d.ends_at is null or d.ends_at > now())
      returning d.id, d.level)
    insert into private.decision_events (decision_id, what, level) select o.id, 'replaced', o.level from old o;
  end if;
  perform private.notify(p_user_id, 'decision', private.decision_facts(v_id, null), true);
  perform private.audit('account.decided', 'account_decisions', v_id,
    jsonb_build_object('level', p_level, 'category', p_category));
  return v_id;
end;
$$;

-- reduce: a lower level, counted from when the decision was made · end: over from now on, the
-- decision stands · reverse: it was wrong. `p_quiet`: the caller tells the reader itself.
create function private.change_decision_row(p_id uuid, p_how text, p_level integer, p_note text, p_quiet boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.account_decisions;
begin
  select * into d from public.account_decisions x where x.id = p_id for update;
  if not found then
    raise exception 'This decision no longer exists.' using errcode = 'P0002';
  end if;
  if d.over_how = 'reversed' or (p_how <> 'reverse' and (d.over_at is not null or d.ends_at <= now())) then
    raise exception 'This decision is already over.' using errcode = 'PT409';
  end if;
  if p_how = 'reduce' then
    if p_level is null or p_level < 1 or p_level >= d.level then
      raise exception 'Choose a lower level.' using errcode = '22023';
    end if;
    update public.account_decisions x
    set level = p_level, ends_at = private.level_end(p_level, d.made_at) where x.id = p_id;
  elsif p_how = 'end' and d.level >= 2 then
    update public.account_decisions x set over_at = now(), over_how = 'ended_early', told_at = now()
    where x.id = p_id;
  elsif p_how = 'reverse' then
    update public.account_decisions x set over_at = now(), over_how = 'reversed', told_at = now()
    where x.id = p_id;
  else
    raise exception 'Unknown action.' using errcode = '22023';
  end if;
  insert into private.decision_events (decision_id, what, level, note)
  values (p_id, case p_how when 'reduce' then 'reduced' when 'end' then 'ended_early' else 'reversed' end,
          p_level, nullif(btrim(p_note), ''));
  if not p_quiet then
    perform private.notify(d.user_id, 'decision_changed',
      private.decision_facts(p_id, case p_how when 'reduce' then 'reduced' when 'end' then 'ended_early'
                                              else 'reversed' end), true);
  end if;
  perform private.audit('account.decision_changed', 'account_decisions', p_id,
    jsonb_build_object('how', p_how, 'from', d.level, 'to', p_level));
end;
$$;

create function private.change_decision(p_id uuid, p_how text, p_level integer, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  perform private.change_decision_row(p_id, p_how, p_level, p_note, false);
end;
$$;

-- As in migration 21, with the words of a decision and of an answer: read when the email is
-- collected, so the queue never holds them.
create or replace function private.mail_detail(p_kind text, p_user_id uuid, p_detail jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_kind in ('decision', 'decision_changed', 'decision_over', 'appeal_answered') then
    p_detail || coalesce((
      select jsonb_strip_nulls(jsonb_build_object('reason', d.reason, 'answer', a.answer))
      from public.account_decisions d left join public.appeals a on a.decision_id = d.id
      where d.id = (p_detail ->> 'id')::uuid and d.user_id = p_user_id), '{}'::jsonb)
  else p_detail end;
$$;

-- ── 7. Appeals ────────────────────────────────────────────────────────────────────────────
create function private.appeal_decision(p_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.account_decisions d
    where d.id = p_id and d.user_id = auth.uid() and d.over_how is distinct from 'reversed'
      and (d.made_at > now() - interval '90 days'
           or (d.over_at is null and (d.ends_at is null or d.ends_at > now())))
  ) then
    raise exception 'This decision cannot be appealed.' using errcode = '42501';
  end if;
  -- The primary key keeps a second one out (23505).
  insert into public.appeals (decision_id, user_id, body) values (p_id, auth.uid(), p_body);
  insert into private.decision_events (decision_id, what) values (p_id, 'appealed');
  -- To the author; the address is in the server's settings.
  insert into private.outbox (kind, detail) values ('author_appeal', '{}'::jsonb);
end;
$$;

create function private.answer_appeal(p_id uuid, p_outcome text, p_level integer, p_answer text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.appeals;
  d public.account_decisions;
begin
  perform private.require_admin_aal2();
  select * into a from public.appeals x where x.decision_id = p_id for update;
  if not found or a.outcome is not null then
    raise exception 'This appeal is not open.' using errcode = 'PT409';
  end if;
  if p_outcome = 'overturned' then
    select * into d from public.account_decisions x where x.id = p_id;
    if d.over_how is distinct from 'reversed' then
      perform private.change_decision_row(p_id, 'reverse', null, null, true);
    end if;
  elsif p_outcome = 'reduced' then
    perform private.change_decision_row(p_id, 'reduce', p_level, null, true);
  elsif p_outcome is distinct from 'upheld' then
    raise exception 'Unknown outcome.' using errcode = '22023';
  end if;
  update public.appeals x set outcome = p_outcome, answer = p_answer, answered_at = now()
  where x.decision_id = p_id;
  if p_outcome <> 'reduced' then
    insert into private.decision_events (decision_id, what) values (p_id, p_outcome);
  end if;
  perform private.notify(a.user_id, 'appeal_answered', private.decision_facts(p_id, p_outcome), true);
  perform private.audit('account.appeal_answered', 'account_decisions', p_id,
    jsonb_build_object('outcome', p_outcome));
end;
$$;

-- New evidence: the appeal is open again. The earlier answer stays in the case's history.
create function private.reopen_appeal(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.appeals;
begin
  perform private.require_admin_aal2();
  select * into a from public.appeals x where x.decision_id = p_id for update;
  if not found or a.outcome is null then
    raise exception 'This appeal is not closed.' using errcode = 'PT409';
  end if;
  update public.appeals x set outcome = null, answer = null, answered_at = null, reopened_at = now()
  where x.decision_id = p_id;
  insert into private.decision_events (decision_id, what, note)
  values (p_id, 'reopened', left(concat_ws(E'\n', nullif(btrim(p_note), ''), a.outcome || ': ' || a.answer), 2000));
  perform private.notify(a.user_id, 'appeal_answered', private.decision_facts(p_id, 'reopened'), true);
  perform private.audit('account.appeal_reopened', 'account_decisions', p_id, '{}'::jsonb);
end;
$$;

-- Tells readers whose restriction has run its time; each once. Run by the regular job.
create function private.tell_ended()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_user uuid;
  v_count integer := 0;
begin
  for v_id, v_user in
    update public.account_decisions d set told_at = now()
    where d.told_at is null and d.over_at is null and d.ends_at <= now()
    returning d.id, d.user_id
  loop
    insert into private.decision_events (decision_id, what) values (v_id, 'time_over');
    -- Not weeks later: a restored backup or a long stop of the job stays quiet.
    if exists (select 1 from public.account_decisions d
               where d.id = v_id and d.ends_at > now() - interval '3 days') then
      perform private.notify(v_user, 'decision_over', private.decision_facts(v_id, 'time_over'), true);
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- ── 8. When an account is deleted ─────────────────────────────────────────────────────────
-- Everything about it goes with it. What stays for 90 days names a kind of case, a level, how it
-- ended and a month: enough to see whether the rules are used fairly, not whom they met.
create function private.archive_decisions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.moderation_archive (category, level, how, appeal, month)
  select d.category, d.level,
         coalesce(d.over_how, case when d.ends_at <= now() then 'time_over' else 'stood' end),
         a.outcome, date_trunc('month', d.made_at at time zone 'UTC')::date
  from public.account_decisions d left join public.appeals a on a.decision_id = d.id
  -- Resolved cases only: neither a restriction that still runs nor an unanswered appeal.
  where d.user_id = old.id and (a.decision_id is null or a.outcome is not null)
    and (d.level = 1 or d.over_at is not null or d.ends_at <= now());
  return old;
end;
$$;
create trigger profiles_archive_decisions before delete on public.profiles
  for each row execute function private.archive_decisions();

-- ── 9. What the Author Studio reads ───────────────────────────────────────────────────────
create function private.moderation_counts()
returns table (reports integer, flags integer, appeals integer, restricted integer, urgent integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return query select
    (select count(distinct r.comment_id)::integer from public.comment_reports r where r.outcome is null),
    (select count(*)::integer from private.moderation_flags f where f.closed_at is null),
    (select count(*)::integer from public.appeals a where a.outcome is null),
    (select count(*)::integer from public.account_decisions d
     where d.level >= 2 and d.over_at is null and (d.ends_at is null or d.ends_at > now())),
    (select count(*)::integer from private.moderation_flags f
     where f.closed_at is null and f.kind = 'serious_report');
end;
$$;

create function private.comment_case(p_comment_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'user', c.user_id, 'author', p.display_name, 'body', c.body, 'status', c.status,
    'review', c.review_since, 'created', c.created_at, 'edited', c.edited_at, 'reply', c.parent_id is not null,
    'replies', (select count(*) from public.comments x where x.parent_id = c.id),
    'work', w.title, 'slug', w.slug,
    'reports', coalesce((
      select jsonb_agg(jsonb_build_object('category', r.category, 'serious', r.serious, 'reason', r.reason,
               'at', r.created_at, 'by', q.display_name, 'by_id', r.reporter_id,
               'words', case when r.seen_text is distinct from c.body then r.seen_text end)
               order by r.created_at)
      from public.comment_reports r join public.profiles q on q.id = r.reporter_id
      where r.comment_id = c.id and r.outcome is null), '[]'::jsonb))
  from public.comments c
  join public.profiles p on p.id = c.user_id
  join public.works w on w.id = c.work_id
  where c.id = p_comment_id;
$$;

create function private.decision_case(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', d.id, 'user', d.user_id, 'reader', p.display_name, 'level', d.level, 'category', d.category,
    'reason', d.reason, 'made', d.made_at, 'ends', d.ends_at, 'over', d.over_at, 'how', d.over_how,
    'running', d.level >= 2 and d.over_at is null and (d.ends_at is null or d.ends_at > now()),
    'appeal', (select jsonb_build_object('body', a.body, 'at', a.created_at, 'outcome', a.outcome,
                 'answer', a.answer, 'answered', a.answered_at, 'reopened', a.reopened_at)
               from public.appeals a where a.decision_id = d.id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('at', e.at, 'what', e.what, 'level', e.level,
                 'note', e.note) order by e.id), '[]'::jsonb)
               from private.decision_events e where e.decision_id = d.id))
  from public.account_decisions d join public.profiles p on p.id = d.user_id where d.id = p_id;
$$;

-- One list of the Moderation pages. `p_page` counts from 0; 31 rows: 30 to show, and whether there
-- are more.
create function private.moderation_list(p_part text, p_page integer)
returns setof jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_skip integer := greatest(coalesce(p_page, 0), 0) * 30;
begin
  perform private.require_admin_aal2();
  if p_part = 'reports' then
    return query
      select private.comment_case(q.comment_id) from (
        select r.comment_id, bool_or(r.serious or r.category in ('threats', 'privacy')) as urgent,
               min(r.created_at) as first
        from public.comment_reports r where r.outcome is null group by r.comment_id
      ) q order by q.urgent desc, q.first limit 31 offset v_skip;
  elsif p_part = 'flags' then
    return query
      select jsonb_build_object('id', f.id, 'user', f.user_id, 'reader', p.display_name, 'kind', f.kind,
               'times', f.times, 'at', f.created_at, 'last', f.last_at,
               'comment', case when f.comment_id is not null then private.comment_case(f.comment_id) end)
      from private.moderation_flags f join public.profiles p on p.id = f.user_id
      where f.closed_at is null
      order by (f.kind = 'serious_report') desc, f.created_at limit 31 offset v_skip;
  elsif p_part = 'restrictions' then
    return query
      select private.decision_case(d.id) from public.account_decisions d
      where d.level >= 2 and d.over_at is null and (d.ends_at is null or d.ends_at > now())
      order by d.made_at desc limit 31 offset v_skip;
  elsif p_part = 'appeals' then
    return query
      select private.decision_case(a.decision_id) from public.appeals a
      where a.outcome is null order by coalesce(a.reopened_at, a.created_at) limit 31 offset v_skip;
  elsif p_part = 'history' then
    return query
      select private.decision_case(d.id) from public.account_decisions d
      order by d.made_at desc limit 31 offset v_skip;
  elsif p_part = 'evidence' then
    return query
      select jsonb_build_object('id', e.id, 'user', e.user_id, 'reader', p.display_name, 'body', e.body,
               'written', e.written_at, 'what', e.what, 'reports', e.reports, 'at', e.created_at, 'work', w.title)
      from private.moderation_evidence e join public.profiles p on p.id = e.user_id
      left join public.works w on w.id = e.work_id
      order by e.created_at desc limit 31 offset v_skip;
  elsif p_part = 'archive' then
    return query
      select jsonb_build_object('category', a.category, 'level', a.level, 'how', a.how, 'appeal', a.appeal,
               'month', a.month, 'expires', a.expires_at)
      from private.moderation_archive a where a.expires_at > now()
      order by a.month desc, a.id limit 31 offset v_skip;
  else
    raise exception 'Unknown list.' using errcode = '22023';
  end if;
end;
$$;

-- One reader, for deciding about them: no email address.
create function private.moderation_reader(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return (
    select jsonb_build_object(
      'id', p.id, 'name', p.display_name, 'joined', p.created_at,
      'admin', exists (select 1 from public.user_roles r where r.user_id = p.id),
      'decisions', (select coalesce(jsonb_agg(private.decision_case(d.id) order by d.made_at desc), '[]'::jsonb)
                    from public.account_decisions d where d.user_id = p.id),
      'comments', (select coalesce(jsonb_agg(private.comment_case(q.id) order by q.created_at desc), '[]'::jsonb)
                   from (select c.id, c.created_at from public.comments c where c.user_id = p.id
                         order by c.created_at desc limit 20) q),
      'evidence', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'body', e.body, 'written', e.written_at,
                            'what', e.what, 'reports', e.reports, 'at', e.created_at) order by e.created_at desc),
                            '[]'::jsonb)
                   from private.moderation_evidence e where e.user_id = p.id))
    from public.profiles p where p.id = p_user_id);
end;
$$;

-- ── 10. Privileges and wrappers ───────────────────────────────────────────────────────────
revoke all on function
  private.raise_flag(uuid, text, uuid), private.flag_since(uuid, text, interval),
  private.note_comment_attempt(uuid, text), private.comments_attempt(), private.refused_comment(text),
  private.level_end(integer, timestamptz), private.restriction(uuid), private.reader_state(),
  private.comment_reports_before(), private.comment_reports_after(),
  private.comment_placeholders(uuid), private.keep_evidence(uuid, text),
  private.comments_before_delete(), private.moderate_comment(uuid, text), private.close_flag(uuid),
  private.decision_facts(uuid, text), private.decide_account(uuid, integer, text, text),
  private.change_decision_row(uuid, text, integer, text, boolean),
  private.change_decision(uuid, text, integer, text), private.appeal_decision(uuid, text),
  private.answer_appeal(uuid, text, integer, text), private.reopen_appeal(uuid, text),
  private.tell_ended(), private.archive_decisions(), private.moderation_counts(),
  private.comment_case(uuid), private.decision_case(uuid), private.moderation_list(text, integer),
  private.moderation_reader(uuid)
from public, anon, authenticated;
grant execute on function private.comment_placeholders(uuid) to anon, authenticated;
grant execute on function
  private.refused_comment(text), private.reader_state(), private.moderate_comment(uuid, text),
  private.close_flag(uuid), private.decide_account(uuid, integer, text, text),
  private.change_decision(uuid, text, integer, text), private.appeal_decision(uuid, text),
  private.answer_appeal(uuid, text, integer, text), private.reopen_appeal(uuid, text),
  private.moderation_counts(), private.moderation_list(text, integer), private.moderation_reader(uuid)
to authenticated;

create function public.reader_state()
returns table (unread integer, terms text, restriction smallint)
language sql stable security invoker set search_path = ''
as $$ select * from private.reader_state(); $$;
create function public.comment_placeholders(p_work_id uuid)
returns table (id uuid, parent_id uuid, created_at timestamptz)
language sql stable security invoker set search_path = ''
as $$ select * from private.comment_placeholders(p_work_id); $$;
create function public.refused_comment(p_body text)
returns void language sql security invoker set search_path = ''
as $$ select private.refused_comment(p_body); $$;
create function public.moderate_comment(p_comment_id uuid, p_action text)
returns uuid language sql security invoker set search_path = ''
as $$ select private.moderate_comment(p_comment_id, p_action); $$;
create function public.close_flag(p_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.close_flag(p_id); $$;
create function public.decide_account(p_user_id uuid, p_level integer, p_category text, p_reason text)
returns uuid language sql security invoker set search_path = ''
as $$ select private.decide_account(p_user_id, p_level, p_category, p_reason); $$;
create function public.change_decision(p_id uuid, p_how text, p_level integer default null, p_note text default null)
returns void language sql security invoker set search_path = ''
as $$ select private.change_decision(p_id, p_how, p_level, p_note); $$;
create function public.appeal_decision(p_id uuid, p_body text)
returns void language sql security invoker set search_path = ''
as $$ select private.appeal_decision(p_id, p_body); $$;
create function public.answer_appeal(p_id uuid, p_outcome text, p_answer text, p_level integer default null)
returns void language sql security invoker set search_path = ''
as $$ select private.answer_appeal(p_id, p_outcome, p_level, p_answer); $$;
create function public.reopen_appeal(p_id uuid, p_note text default null)
returns void language sql security invoker set search_path = ''
as $$ select private.reopen_appeal(p_id, p_note); $$;
create function public.moderation_counts()
returns table (reports integer, flags integer, appeals integer, restricted integer, urgent integer)
language sql stable security invoker set search_path = ''
as $$ select * from private.moderation_counts(); $$;
create function public.moderation_list(p_part text, p_page integer default 0)
returns setof jsonb language sql stable security invoker set search_path = ''
as $$ select * from private.moderation_list(p_part, p_page); $$;
create function public.moderation_reader(p_user_id uuid)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.moderation_reader(p_user_id); $$;

revoke all on function
  public.reader_state(), public.comment_placeholders(uuid), public.refused_comment(text),
  public.moderate_comment(uuid, text), public.close_flag(uuid),
  public.decide_account(uuid, integer, text, text), public.change_decision(uuid, text, integer, text),
  public.appeal_decision(uuid, text), public.answer_appeal(uuid, text, text, integer),
  public.reopen_appeal(uuid, text), public.moderation_counts(), public.moderation_list(text, integer),
  public.moderation_reader(uuid)
from public, anon, authenticated;
grant execute on function public.comment_placeholders(uuid) to anon, authenticated;
grant execute on function
  public.reader_state(), public.refused_comment(text), public.moderate_comment(uuid, text),
  public.close_flag(uuid), public.decide_account(uuid, integer, text, text),
  public.change_decision(uuid, text, integer, text), public.appeal_decision(uuid, text),
  public.answer_appeal(uuid, text, text, integer), public.reopen_appeal(uuid, text),
  public.moderation_counts(), public.moderation_list(text, integer), public.moderation_reader(uuid)
to authenticated;
