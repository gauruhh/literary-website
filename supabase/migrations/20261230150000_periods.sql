-- Migration 30 · Every period in one place, privacy requests earlier, and what a reader's own download
-- adds (owner, 2026-12-30, decisions 4, 6, 8, 9, 10, 15, 19). Prepared for the owner's review; applied
-- only by the owner, after migration 29.
--
--   * private.kept_for() is the one place for the periods of migration 26, with the new ones: flags and
--     the sign-in records of the login service 90 days, daily totals of the statistics 25 months, marks
--     of suspended addresses until their own date, lines of the list of deletions until no kept backup
--     needs them. tests/unit/policy-values.test.ts compares them with the published policies.
--   * Flags and kept words of comments stay longer only while a case about that account is open.
--   * A privacy request is pointed out 7, 14 and 21 days after it arrived, at least "high" from 14 days
--     and "urgent" from 21. The other requests keep 30, 60 and 90 days without news.
--   * my_records(): what the reader's own download could not read until now.
--
-- STILL NOTHING IS DELETED UNTIL THE OWNER SWITCHES IT ON (private.site_settings.retention_enabled).
--
-- Forward-only. Recovery: recreate retention_step, retention_due and run_jobs (migration 26) and
-- support_quiet_days, support_quiet, support_counts, support_case_shape and support_list (migration 25);
-- drop the new functions, the trigger support_requests_open_since and the column open_since.

-- ── 1. The periods ────────────────────────────────────────────────────────────────────────
create function private.kept_for(p_name text)
returns interval
language sql
immutable
set search_path = ''
as $$
  select case p_name
    when 'security' then interval '90 days'
    when 'sign_ins' then interval '90 days'
    when 'support' then interval '12 months'
    when 'support_unconfirmed' then interval '2 days'
    when 'notices' then interval '90 days'
    when 'reports' then interval '90 days'
    when 'evidence' then interval '90 days'
    when 'flags' then interval '90 days'
    when 'archive' then interval '90 days'
    when 'email' then interval '30 days'
    when 'analytics' then interval '25 months'
    when 'barred' then interval '12 months'
    when 'deletions' then interval '90 days' end;
$$;

create function private.retention_names()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['security', 'sign_ins', 'support', 'support_unconfirmed', 'notices', 'reports', 'evidence',
               'flags', 'archive', 'email', 'analytics', 'barred', 'deletions'];
$$;

-- Something about this account is still being looked at: a report nobody has decided, an appeal
-- without an answer, or the same as a request for help.
create function private.case_open(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.comment_reports r join public.comments c on c.id = r.comment_id
                 where c.user_id = p_user_id and r.outcome is null)
    or exists (select 1 from public.appeals a where a.user_id = p_user_id and a.outcome is null)
    or exists (select 1 from private.support_requests r
               where r.user_id = p_user_id and r.category = 'appeal' and private.support_status(r) <> 'closed');
$$;

create or replace function private.retention_step(p_name text, p_delete boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kept interval := private.kept_for(p_name);
  v_table text;
  v_where text;
  v_count integer := 0;
begin
  case p_name
    when 'security' then
      v_table := 'public.audit_log'; v_where := 't.created_at < now() - $1';
    when 'sign_ins' then
      -- The login service's own records, with network addresses. It may keep them elsewhere instead.
      if to_regclass('auth.audit_log_entries') is null then
        return 0;
      end if;
      v_table := 'auth.audit_log_entries'; v_where := 't.created_at < now() - $1';
    when 'support' then
      v_table := 'private.support_requests'; v_where := 'private.support_closed_at(t) < now() - $1';
    when 'support_unconfirmed' then
      v_table := 'private.support_requests';
      v_where := 't.confirmed_at is null and t.guest_email is not null and t.created_at < now() - $1';
    when 'notices' then
      v_table := 'public.notifications'; v_where := 't.created_at < now() - $1';
    when 'reports' then
      v_table := 'public.comment_reports'; v_where := 't.resolved_at < now() - $1';
    when 'evidence' then
      v_table := 'private.moderation_evidence';
      v_where := 't.created_at < now() - $1 and private.restriction(t.user_id) is null'
        ' and not private.case_open(t.user_id)';
    when 'flags' then
      -- From the last time it was noticed, closed or not: a flag nobody acted on is not a record.
      v_table := 'private.moderation_flags';
      v_where := 't.last_at < now() - $1 and not private.case_open(t.user_id)';
    when 'archive' then
      -- 90 days and 12 months: written into the row when it is made.
      v_table := 'private.moderation_archive'; v_where := 't.expires_at <= now()';
    when 'barred' then
      v_table := 'private.barred_emails'; v_where := 't.expires_at <= now()';
    when 'email' then
      v_table := 'private.outbox'; v_where := 't.done_at < now() - $1';
    when 'deletions' then
      v_table := 'private.deletion_records'; v_where := 't.deleted_at < private.deletions_needed_from()';
    when 'analytics' then
      -- private.analytics_purge() has always done this; here it is counted.
      select sum(x.n)::integer into v_count from (
        select count(*) as n from private.analytics_daily t where t.day < (private.analytics_today() - v_kept)::date
        union all
        select count(*) from private.analytics_site_daily t where t.day < (private.analytics_today() - v_kept)::date
        union all
        select count(*) from private.analytics_referrers_daily t where t.day < (private.analytics_today() - v_kept)::date
        union all
        select count(*) from private.analytics_countries_daily t where t.day < (private.analytics_today() - v_kept)::date
        union all
        select count(*) from private.analytics_devices_daily t where t.day < (private.analytics_today() - v_kept)::date) x;
      if p_delete and v_count > 0 then
        perform private.analytics_purge();
      end if;
      return v_count;
  end case;
  if p_delete then
    -- At most 500 at a time, so a run stays short; the next one goes on.
    execute format('delete from %s where ctid in (select t.ctid from %s t where %s limit 500)', v_table, v_table, v_where)
    using v_kept;
    get diagnostics v_count = row_count;
  else
    execute format('select count(*)::integer from %s t where %s', v_table, v_where) into v_count using v_kept;
  end if;
  return v_count;
end;
$$;

create or replace function private.retention_due()
returns table (name text, rows integer)
language sql
stable
security definer
set search_path = ''
as $$ select n, private.retention_step(n, false) from unnest(private.retention_names()) n; $$;

-- As in migration 26, with the counters and codes that only later activity cleared, and the time of
-- the run for the Studio.
create or replace function private.run_jobs()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_on boolean;
  v_told integer;
  v_due jsonb;
begin
  perform private.require_server();
  if not pg_try_advisory_xact_lock(hashtextextended('jobs', 0)) then
    return jsonb_build_object('busy', true);
  end if;
  v_told := private.tell_ended();
  -- Short-lived fingerprints, tickets and keys that have run out: they are technical, not records.
  delete from private.report_events e where e.created_at < now() - interval '2 days';
  delete from private.rate_events e where e.created_at < now() - interval '2 days';
  delete from private.work_key_failures f where f.created_at < now() - interval '2 days';
  delete from private.comment_attempts a where a.created_at < now() - interval '1 day';
  delete from private.support_events e where e.created_at < now() - interval '1 hour';
  delete from private.support_keys k where k.expires_at <= now();
  delete from private.file_tickets t where t.until <= now();
  -- The visitor codes of the statistics: until the end of the next day, also when nobody visits.
  if exists (select 1 from private.analytics_salts s where s.day < private.analytics_today() - 1) then
    perform private.analytics_purge();
  end if;
  -- A picture that never arrived is not part of its message.
  delete from private.support_files f where f.stored_at is null and f.created_at < now() - interval '1 hour';
  select s.retention_enabled into v_on from private.site_settings s;
  select jsonb_object_agg(n, private.retention_step(n, v_on)) into v_due
  from unnest(private.retention_names()) n;
  update private.site_settings s set jobs_ran_at = now()
  where s.jobs_ran_at is null or s.jobs_ran_at < now() - interval '10 minutes';
  return jsonb_build_object('told', v_told, 'deleting', v_on, 'retention', v_due);
end;
$$;

-- ── 2. Privacy requests ───────────────────────────────────────────────────────────────────
-- From when a request has been waiting for its end: it arrived (a guest's: it was confirmed), or it
-- was opened again. Another message does not start the days anew.
alter table private.support_requests add column open_since timestamptz not null default now();
update private.support_requests set open_since = coalesce(confirmed_at, created_at);

create function private.support_open_since()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (old.status in ('resolved', 'closed') and new.status not in ('resolved', 'closed'))
    or (old.confirmed_at is null and new.confirmed_at is not null) then
    new.open_since := now();
  end if;
  return new;
end;
$$;
create trigger support_requests_open_since before update of status, confirmed_at on private.support_requests
  for each row execute function private.support_open_since();

-- Privacy: full days since it arrived. Others: full days without news.
create or replace function private.support_quiet_days(r private.support_requests)
returns integer
language sql
stable
set search_path = ''
as $$
  select case when r.status in ('resolved', 'closed') or r.confirmed_at is null then 0
              else greatest(0, floor(extract(epoch from
                now() - case when r.category = 'privacy' then r.open_since else r.last_at end) / 86400))::integer end;
$$;
-- Looking at one puts it away until the next step; after the last step it comes back every 7 days
-- (privacy) or every 30.
create or replace function private.support_quiet(r private.support_requests)
returns integer
language sql
stable
set search_path = ''
as $$
  select case
    when r.reviewed_at >= x.since + (d / x.step) * x.step * interval '1 day' then 0
    else least(d / x.step, 3) * x.step end
  from (select case when r.category = 'privacy' then 7 else 30 end as step,
               case when r.category = 'privacy' then r.open_since else r.last_at end as since) x,
    private.support_quiet_days(r) d;
$$;
-- What the author sees: their own choice, or more when a privacy request has waited 14 or 21 days.
create function private.support_urgency(r private.support_requests)
returns text
language sql
stable
set search_path = ''
as $$
  select case when r.category <> 'privacy' or r.priority = 'urgent' then r.priority
              when d >= 21 then 'urgent' when d >= 14 then 'high' else r.priority end
  from private.support_quiet_days(r) d;
$$;

drop function public.support_counts();
drop function private.support_counts();
create function private.support_counts()
returns table (open integer, urgent integer, fresh integer, waiting integer,
               quiet7 integer, quiet14 integer, quiet21 integer,
               quiet30 integer, quiet60 integer, quiet90 integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return query
    select (count(*) filter (where x.mine))::integer,
           (count(*) filter (where x.priority = 'urgent' and (x.mine or x.quiet > 0)))::integer,
           (count(*) filter (where x.status = 'submitted'))::integer,
           -- What the navigation shows: each request once, however many reasons it has.
           (count(*) filter (where x.mine or x.quiet > 0))::integer,
           (count(*) filter (where x.quiet = 7))::integer,
           (count(*) filter (where x.quiet = 14))::integer,
           (count(*) filter (where x.quiet = 21))::integer,
           (count(*) filter (where x.quiet = 30))::integer,
           (count(*) filter (where x.quiet = 60))::integer,
           (count(*) filter (where x.quiet = 90))::integer
    from (select r.status, private.support_urgency(r) as priority,
                 r.status in ('submitted', 'review') as mine, private.support_quiet(r) as quiet
          from private.support_requests r
          where r.status not in ('resolved', 'closed') and r.confirmed_at is not null) x;
end;
$$;

create or replace function private.support_case_shape(p_id uuid, p_full boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.support_shape(r.id, p_full) || jsonb_build_object(
    'priority', private.support_urgency(r), 'user', r.user_id, 'reader', p.display_name, 'email', r.guest_email,
    'locale', r.locale, 'closed', private.support_closed_at(r),
    'quiet', private.support_quiet(r), 'quiet_days', private.support_quiet_days(r),
    'reviewed', case when r.reviewed_at >= case when r.category = 'privacy' then r.open_since else r.last_at end
                     then r.reviewed_at end,
    'individual', private.support_individual(r),
    'first', (select left(m.body, 160) from private.support_messages m where m.request_id = r.id
              order by m.created_at, m.id limit 1))
  from private.support_requests r left join public.profiles p on p.id = r.user_id where r.id = p_id;
$$;

create or replace function private.support_list(
  p_view text, p_category text, p_priority text, p_find text, p_page integer, p_quiet integer
)
returns setof jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return query
    select private.support_case_shape(r.id, false) from private.support_requests r
    where r.confirmed_at is not null
      and (p_category is null or r.category = p_category)
      and (p_priority is null or private.support_urgency(r) = p_priority)
      and (p_quiet is null or private.support_quiet(r) = p_quiet)
      and case
        -- A number finds a request wherever it is: "GAU-2026-00125", "2026-125" or "125".
        when nullif(btrim(p_find), '') is not null then
          r.ref = upper(btrim(p_find))
          or (btrim(p_find) ~ '^[0-9]{1,9}$' and split_part(r.ref, '-', 3)::bigint = btrim(p_find)::bigint)
        when p_view = 'waiting' then r.status = 'waiting'
        when p_view = 'quiet' then private.support_quiet(r) > 0
        when p_view = 'done' then r.status in ('resolved', 'closed')
        when p_view = 'all' then true
        else r.status in ('submitted', 'review') end
    -- By how far along they are: a privacy request at its last step comes with those at theirs.
    order by case when p_view = 'quiet' then private.support_quiet(r) / case when r.category = 'privacy' then 7 else 30 end
             end desc nulls last,
             case when r.status in ('resolved', 'closed') then 9
                  else array_position(array['urgent', 'high', 'normal', 'low'], private.support_urgency(r)) end,
             case when r.status in ('resolved', 'closed') then null else r.last_at end,
             r.last_at desc
    limit 31 offset greatest(coalesce(p_page, 0), 0) * 30;
end;
$$;

-- ── 3. The reader's own records ───────────────────────────────────────────────────────────
-- For their download: the words of their comments that were removed and are still kept, and which
-- kind of report they sent. Never who reported a comment of theirs, nor that anybody did.
create function private.my_records()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'removed_comments', (
      select coalesce(jsonb_agg(jsonb_build_object('comment_id', e.comment_id, 'work_id', e.work_id, 'body', e.body,
               'written_at', e.written_at, 'removed_at', e.created_at) order by e.created_at), '[]'::jsonb)
      from private.moderation_evidence e where e.user_id = auth.uid() and e.what = 'removed'),
    'reports_sent', (
      select coalesce(jsonb_agg(jsonb_build_object('comment_id', r.comment_id, 'category', r.category,
               'words', r.reason, 'sent_at', r.created_at, 'decided_at', r.resolved_at) order by r.created_at), '[]'::jsonb)
      from public.comment_reports r where r.reporter_id = auth.uid()))
  where auth.uid() is not null;
$$;

revoke all on function private.kept_for(text), private.retention_names(), private.case_open(uuid),
  private.support_open_since(), private.support_urgency(private.support_requests), private.support_counts(),
  private.my_records() from public, anon, authenticated;
grant execute on function private.support_counts(), private.my_records() to authenticated;
create function public.support_counts()
returns table (open integer, urgent integer, fresh integer, waiting integer,
               quiet7 integer, quiet14 integer, quiet21 integer,
               quiet30 integer, quiet60 integer, quiet90 integer)
language sql stable security invoker set search_path = ''
as $$ select * from private.support_counts(); $$;
create function public.my_records()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.my_records(); $$;
revoke all on function public.support_counts(), public.my_records() from public, anon, authenticated;
grant execute on function public.support_counts(), public.my_records() to authenticated;
