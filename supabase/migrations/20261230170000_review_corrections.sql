-- Migration 32 · Corrections after the independent review of 2026-12-30 (findings 2 to 10;
-- docs/status/2026-12-30-independent-review-corrections.md). Prepared for the owner's review; applied
-- only by the owner, in one go with migrations 29 to 31 and never without them (docs/runbooks/
-- backup-restore.md, section 5 E: a database that stops at 29, 30 or 31 writes lists that are refused).
--
--   1. Every reaction has a number of its own for the list of deletions, also one given before names
--      were shown. The public number of such a reaction stays empty.
--   2. A help request that is deleted is on the list, whoever or whatever deleted it.
--   3. Statistics: what is older than 25 months waits for the owner's switch like every other period.
--      The visitor codes still go after two days, and rare countries and sites are still put together.
--   4. Accepted Terms: only the version that the registration page really showed is written down.
--   5. A report looks at the comment after waiting for its turn, so it cannot hide again what the author
--      has just looked at.
--   6. Recovery: a list carries a number that only grows and says to which database's history it
--      belongs; it also says which works, chapters and collections are public. What was withdrawn,
--      protected or deleted after the backup is not public again. NO MANUSCRIPT IS DELETED: a work that
--      is not on the list goes to the Trash. Whether the old database is lost is said when the list is
--      applied, and then no reply email is on, whatever the list says about itself.
--      Second review (30 December 2026): the policies are compared both ways and a copy without one of
--      them stays closed; no period ends during a restore or by itself after it; every list says where
--      each database it goes back to began, and which copy outside is known to have arrived.
--      Third review (30 December 2026): what is kept back after one restore is kept back after the next; a
--      help request keeps the day of its final closure; nobody gets the use of the schema by a guess; the
--      switch for periods is off in every restored copy, whichever step was forgotten; the summaries and
--      reasons of the policies are compared like their texts.
--      Fifth review (1 January 2027): an account's deletion that is newer than the list still closes its help
--      requests, on the right day; the regular job waits for nobody who writes a list.
--
-- EXISTING ROWS: every reaction gets its number (nothing else about it changes). Nothing is deleted.
--
-- Forward-only. Recovery: recreate the replaced functions from migrations 22, 23, 24, 29, 30 and 31; drop the
-- trigger support_requests_record_deletion and the new functions; the columns may stay.

-- ── 1. Reactions ──────────────────────────────────────────────────────────────────────────
alter table public.reactions add column recovery_id uuid;
comment on column public.reactions.recovery_id is
  'Its number on the list of deletions. shown_as is the public one, and is empty for older reactions.';
-- For those that exist: always the same number for the same reaction, so an older backup that is brought
-- up to this migration names them alike.
update public.reactions r set recovery_id =
  md5(concat_ws('/', 'reaction', r.work_id, r.user_id, r.kind, extract(epoch from r.created_at)))::uuid;
alter table public.reactions alter column recovery_id set default gen_random_uuid();
alter table public.reactions alter column recovery_id set not null;
create unique index reactions_recovery_id_idx on public.reactions (recovery_id);

-- As in migration 29, with that number, and for help requests.
create or replace function private.record_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if tg_argv[0] in ('account', 'request') then
    v_id := old.id;
  -- With an account or a work goes everything of it; the account's own line, or the work's absence
  -- from the owner's list, says enough.
  elsif not exists (select 1 from public.profiles p where p.id = old.user_id)
    or not exists (select 1 from public.works w where w.id = old.work_id) then
    return null;
  elsif tg_argv[0] = 'reaction' then
    v_id := old.recovery_id;
  else
    v_id := old.id;
  end if;
  insert into private.deletion_records (kind, id) values (tg_argv[0], v_id) on conflict do nothing;
  delete from private.recovery_doubts d where d.id = v_id;
  return null;
end;
$$;
create or replace function private.recovery_left()
returns table (kind text, left_over integer)
language sql
stable
set search_path = ''
as $$
  select 'account', count(*)::integer from private.deletion_records d
    where d.kind = 'account' and (exists (select 1 from auth.users u where u.id = d.id)
      or exists (select 1 from public.profiles p where p.id = d.id))
  union all select 'comment', count(*)::integer from private.deletion_records d
    where d.kind = 'comment' and exists (select 1 from public.comments c where c.id = d.id)
  union all select 'reaction', count(*)::integer from private.deletion_records d
    where d.kind = 'reaction' and exists (select 1 from public.reactions r where d.id in (r.recovery_id, r.shown_as))
  union all select 'request', count(*)::integer from private.deletion_records d
    where d.kind = 'request' and exists (select 1 from private.support_requests r where r.id = d.id);
$$;

-- ── 2. Help requests ──────────────────────────────────────────────────────────────────────
-- By the author, by a period that has ended, or because a guest never confirmed it.
create trigger support_requests_record_deletion after delete on private.support_requests
  for each row execute function private.record_deletion('request');

-- ── 3. Statistics ─────────────────────────────────────────────────────────────────────────
-- As in migration 23, without the totals of more than 25 months: what may never be kept (the day's
-- codes) and what is always put together goes on without a switch.
create or replace function private.analytics_purge()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.analytics_today();
begin
  delete from private.analytics_salts where day < v_today - 1;
  delete from private.analytics_visitors where day < v_today - 1;
  delete from private.analytics_visitor_works where day < v_today - 1;

  with small as (
    delete from private.analytics_referrers_daily r
    where r.day < v_today and r.host <> 'other' and r.views < 5
    returning r.day, r.views
  )
  insert into private.analytics_referrers_daily as t (day, host, views)
  select s.day, 'other', sum(s.views)::integer from small s group by s.day
  on conflict (day, host) do update set views = t.views + excluded.views;

  with small as (
    delete from private.analytics_countries_daily c
    where c.day < v_today and c.country <> 'other' and c.views < 5
    returning c.day, c.views, c.visitor_days
  )
  insert into private.analytics_countries_daily as t (day, country, views, visitor_days)
  select s.day, 'other', sum(s.views)::integer, sum(s.visitor_days)::integer from small s group by s.day
  on conflict (day, country) do update
    set views = t.views + excluded.views, visitor_days = t.visitor_days + excluded.visitor_days;
end;
$$;

-- ── 4. The Terms at registration ──────────────────────────────────────────────────────────
-- As in migration 31, with the version that was shown.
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
  -- Without the registration page nobody has asked for an age.
  insert into public.profile_settings (user_id, age_declared, age_declared_at, age_due)
  values (new.id, v_age, case when v_age is not null then now() end, v_age is null);
  -- That page says that whoever registers agrees to the Terms, and sends the version it showed. If that
  -- is not the one in force now (a page left open, a new version in between, no page at all), nothing is
  -- written down and the reader is asked like everybody for whom a version is waiting.
  insert into public.terms_acceptances (user_id, version)
  select new.id, private.current_terms()
  where v_age is not null and new.raw_user_meta_data ->> 'terms_version' = private.current_terms();
  return new;
end;
$$;

-- ── 5. A report and a decision at the same moment ─────────────────────────────────────────
-- As in migration 24, in another order.
create or replace function private.comment_reports_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.comments;
  v_hide boolean;
begin
  delete from private.report_events e where e.created_at < now() - interval '2 days';
  -- One report about an account at a time. Only then the comment is read, and held until the end: what
  -- the author has decided about it meanwhile counts.
  perform pg_advisory_xact_lock(hashtextextended('reported:' ||
    (select x.user_id from public.comments x where x.id = new.comment_id)::text, 0));
  select * into c from public.comments x where x.id = new.comment_id for no key update;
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

-- ── 6. Recovery ───────────────────────────────────────────────────────────────────────────
alter table private.site_settings
  -- Which databases this one goes back to, the present one last. A backup keeps it. A restored copy
  -- gets a new last entry when it opens: from then on it and the old database are two.
  add column histories uuid[] not null default array[gen_random_uuid()],
  -- The number of the last list written here. Every list has a higher one than the backups before it.
  add column list_seq bigint not null default 0,
  -- Of the newest copy that has arrived outside, and of the list that was applied after a restore.
  add column copy_seq bigint,
  add column applied_seq bigint,
  -- The numbers at which each of those databases began, and the sum of the list that was applied.
  add column began bigint[] not null default array[0]::bigint[],
  add column applied_sum text,
  -- The policy versions of that list: the copy opens only when it has exactly these.
  add column expected_policies jsonb,
  -- Who had the use of the schema "public" before it was closed. Empty: nobody, and that was looked up.
  -- Null while it is closed: not known; then it does not open until somebody says it (recovery_usage).
  add column closed_usage text[],
  -- Nobody had it when this migration came, and nobody had written down who did before.
  add column usage_unknown boolean not null default false;
-- The same for the running database and for its older backups, once they are brought up to here.
update private.site_settings set histories = array[md5('gauruh-history/' || (
    select r.user_id::text from public.user_roles r where r.role = 'admin' order by r.granted_at, r.user_id limit 1))::uuid]
where exists (select 1 from public.user_roles r where r.role = 'admin');
-- A copy that was closed before this migration: closed as a restored one, and no earlier list counts. No
-- period ends in it. The old database, closed for a move, keeps its switch.
update private.site_settings set closed_as = coalesce(closed_as, 'restored'), reconciled_at = null, list_final = null,
  retention_enabled = retention_enabled and closed_as is not distinct from 'source'
where closed_at is not null;
-- What scripts/backup/close-restored.sh saw before it closed an older backup.
do $$ begin
  if to_regclass('private.closed_usage_note') is not null then
    update private.site_settings set closed_usage = (select n.roles from private.closed_usage_note n);
    drop table private.closed_usage_note;
  end if;
end $$;
update private.site_settings set usage_unknown = true
where closed_usage is null and not exists (
  select 1 from pg_catalog.pg_namespace n, pg_catalog.aclexplode(coalesce(n.nspacl, pg_catalog.acldefault('n', n.nspowner))) a
  where n.nspname = 'public' and a.privilege_type = 'USAGE'
    and (a.grantee = 0 or a.grantee in ('anon'::regrole, 'authenticated'::regrole)));

-- What a period must not end after a restore, because the backup does not know what happened since:
--   account  registered, not confirmed in the backup   request  the same for a guest's help request
--   case     an account whose records are needed: something about it was open in the old database
-- until: empty when the list shows that the old state is wrong; otherwise the period once more, from the
-- restore. Numbers only. Every list takes them along, so the next restore keeps them, too. An account or
-- request that is confirmed after all needs its line no longer: it goes when the next list is written
-- (settle_doubts). A case never goes by itself: whoever has settled one deletes its line (runbook, section
-- 5 E); the next list then says so by leaving it out.
create table private.recovery_doubts (
  kind text not null check (kind in ('account', 'request', 'case')),
  id uuid not null,
  until timestamptz,
  primary key (kind, id)
);
alter table private.recovery_doubts enable row level security;
revoke all on private.recovery_doubts from public, anon, authenticated;
create function private.in_doubt(p_kind text, p_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from private.recovery_doubts d
                 where d.kind = p_kind and d.id = p_id and (d.until is null or d.until > now()));
$$;
-- Whoever has confirmed is no longer in doubt. An older backup, where it is still unconfirmed, does not bring
-- the end of a period back: the list does not have it as waiting, so it is kept there anew.
create function private.settle_doubts()
returns void
language sql
set search_path = ''
as $$
  delete from private.recovery_doubts d
  where d.kind = 'account' and exists (select 1 from auth.users u
      where u.id = d.id and (u.email_confirmed_at is not null or u.last_sign_in_at is not null))
    or d.kind = 'request' and exists (select 1 from private.support_requests r where r.id = d.id and r.confirmed_at is not null);
$$;
-- As in migration 30, with those.
create or replace function private.case_open(p_user_id uuid)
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
               where r.user_id = p_user_id and r.category = 'appeal' and private.support_status(r) <> 'closed')
    or private.in_doubt('case', p_user_id);
$$;
-- As in migration 31, without what is in doubt; the old totals of the statistics are deleted here and
-- nowhere else.
create or replace function private.retention_step(p_name text, p_delete boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kept interval := private.kept_for(p_name);
  -- The same, written into the conditions that use it; not every kind does.
  v_since text := format('now() - %L::interval', v_kept);
  v_table text;
  v_where text;
  v_count integer := 0;
  v_rows integer;
begin
  case p_name
    when 'security' then
      v_table := 'public.audit_log'; v_where := 't.created_at < ' || v_since;
    when 'sign_ins' then
      -- The login service's own records, with network addresses. It may keep them elsewhere instead.
      if to_regclass('auth.audit_log_entries') is null then
        return 0;
      end if;
      v_table := 'auth.audit_log_entries'; v_where := 't.created_at < ' || v_since;
    when 'unconfirmed' then
      -- The address was never confirmed and nobody ever signed in. The time of the last link is the login
      -- service's own column. Whoever confirms while this runs has a newer row, which is left alone.
      v_table := 'auth.users';
      v_where := 't.email_confirmed_at is null and t.last_sign_in_at is null and t.created_at < ' || v_since ||
        ' and coalesce((to_jsonb(t) ->> ''confirmation_sent_at'')::timestamptz, t.created_at) < now() - interval ''1 day'''
        ' and not exists (select 1 from public.user_roles r where r.user_id = t.id)'
        ' and not private.in_doubt(''account'', t.id)';
    when 'support' then
      v_table := 'private.support_requests'; v_where := 'private.support_closed_at(t) < ' || v_since;
    when 'support_unconfirmed' then
      v_table := 'private.support_requests';
      v_where := 't.confirmed_at is null and t.guest_email is not null and t.created_at < ' || v_since ||
        ' and not private.in_doubt(''request'', t.id)';
    when 'notices' then
      v_table := 'public.notifications'; v_where := 't.created_at < ' || v_since;
    when 'reports' then
      v_table := 'public.comment_reports'; v_where := 't.resolved_at < ' || v_since;
    when 'evidence' then
      v_table := 'private.moderation_evidence';
      v_where := 't.created_at < ' || v_since || ' and private.restriction(t.user_id) is null'
        ' and not private.case_open(t.user_id)';
    when 'flags' then
      -- From the last time it was noticed, closed or not: a flag nobody acted on is not a record.
      v_table := 'private.moderation_flags';
      v_where := 't.last_at < ' || v_since || ' and not private.case_open(t.user_id)';
    when 'archive' then
      -- 90 days and 12 months: written into the row when it is made.
      v_table := 'private.moderation_archive'; v_where := 't.expires_at <= now()';
    when 'barred' then
      v_table := 'private.barred_emails'; v_where := 't.expires_at <= now()';
    when 'email' then
      v_table := 'private.outbox'; v_where := 't.done_at < ' || v_since;
    when 'deletions' then
      v_table := 'private.deletion_records'; v_where := 't.deleted_at < private.deletions_needed_from()';
    when 'analytics' then
      -- The daily totals. Only here, so only when deletion is switched on (or counted for the author).
      foreach v_table in array array['analytics_daily', 'analytics_site_daily', 'analytics_referrers_daily',
                                     'analytics_countries_daily', 'analytics_devices_daily'] loop
        v_where := format('day < (private.analytics_today() - %L::interval)::date', v_kept);
        if p_delete then
          execute format('delete from private.%I where %s', v_table, v_where);
          get diagnostics v_rows = row_count;
        else
          execute format('select count(*)::integer from private.%I where %s', v_table, v_where) into v_rows;
        end if;
        v_count := v_count + v_rows;
      end loop;
      return v_count;
  end case;
  if p_delete then
    -- At most 500 at a time, so a run stays short; the next one goes on.
    execute format('delete from %s where ctid in (select t.ctid from %s t where %s limit 500)', v_table, v_table, v_where);
    get diagnostics v_count = row_count;
  else
    execute format('select count(*)::integer from %s t where %s', v_table, v_where) into v_count;
  end if;
  return v_count;
end;
$$;

-- All words of a version that readers see, as a number: two versions with the same name are not always the same.
create function private.policy_sum(p_text_en text, p_text_ne text, p_summary_en text, p_summary_ne text, p_urgent_reason text)
returns text language sql immutable set search_path = ''
as $$ select encode(extensions.digest(jsonb_build_array(p_text_en, p_text_ne, p_summary_en, p_summary_ne, p_urgent_reason)::text, 'sha256'), 'hex'); $$;
-- The times in one form, whatever the time zone of whoever asks: two lines are the same or they are not.
create function private.policy_line(v public.policy_versions)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_array(v.policy, v.version, to_char(v.effective_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    to_char(v.published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), v.change,
    private.policy_sum(v.text_en, v.text_ne, v.summary_en, v.summary_ne, v.urgent_reason));
$$;
-- As in migration 22. While a restored copy is closed, a version that was withdrawn since the backup goes
-- again, also when its day has come meanwhile: in the old database it never applied.
create or replace function private.policy_versions_keep()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and (old.effective_at > now()
    or exists (select 1 from private.site_settings s where s.closed_as = 'restored')) then
    return old;
  end if;
  raise exception 'A published policy version cannot be changed.' using errcode = '42501';
end;
$$;

-- The next list. The row is held until the end, and what the list says is read after that: a list with a
-- higher number never knows less than one with a lower number.
create function private.next_list(p_if_changed boolean)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  s private.site_settings;
  v_list jsonb;
  v_at timestamptz;
  v_sha256 bytea;
begin
  select * into s from private.site_settings for update;
  if s.closed_as = 'restored' then
    raise exception 'This is the restored database. The list comes from the old one, or from its newest copy.'
      using errcode = '55000';
  end if;
  perform private.settle_doubts();
  v_at := clock_timestamp();
  select jsonb_build_object(
    'format', 'gauruh-deletions', 'version', 3, 'histories', to_jsonb(s.histories), 'began', to_jsonb(s.began),
    -- Nothing can have changed after it: the database was closed before it was written.
    'final', s.closed_at is not null and s.closed_as is not distinct from 'source',
    'records', (select coalesce(jsonb_agg(jsonb_build_array(d.kind, d.id, d.deleted_at) order by d.deleted_at, d.id), '[]'::jsonb)
                from private.deletion_records d),
    'barred', (select coalesce(jsonb_agg(jsonb_build_array(encode(b.mark, 'hex'), b.expires_at) order by b.expires_at, b.mark), '[]'::jsonb)
               from private.barred_emails b where b.expires_at > now()),
    -- Who has switched reply emails off.
    'silent', (select coalesce(jsonb_agg(p.user_id order by p.user_id), '[]'::jsonb)
               from public.profile_settings p where not p.reply_emails),
    'terms', (select coalesce(jsonb_agg(jsonb_build_array(a.user_id, a.version, a.accepted_at) order by a.accepted_at, a.user_id), '[]'::jsonb)
              from public.terms_acceptances a),
    -- Which versions are published, from when, and the sum of their words, which are public.
    'policies', (select coalesce(jsonb_agg(private.policy_line(v) order by v.effective_at, v.policy), '[]'::jsonb) from public.policy_versions v),
    -- Whether periods end here. Only told after a restore: it is always off there.
    'deleting', s.retention_enabled,
    -- Registered and not confirmed, a guest's request likewise. Numbers only, here and in the next three.
    'waiting', (select coalesce(jsonb_agg(jsonb_build_array(x.kind, x.id) order by x.kind, x.id), '[]'::jsonb) from (
        select 'account' as kind, u.id from auth.users u where u.email_confirmed_at is null and u.last_sign_in_at is null
        union all select 'request', r.id from private.support_requests r where r.confirmed_at is null and r.guest_email is not null) x),
    -- What is kept back since an earlier restore: without it the next copy would take 'waiting' at its word.
    'held', (select coalesce(jsonb_agg(jsonb_build_array(d.kind, d.id, d.until) order by d.kind, d.id), '[]'::jsonb)
             from private.recovery_doubts d where d.until is null or d.until > now()),
    -- Help requests: how far, the days the 14 days and the 12 months are counted from, and whether the account of
    -- the sender is gone: if not, a deletion that is noted after this list still has to close it.
    'requests', (select coalesce(jsonb_agg(jsonb_build_array(r.id, r.status, r.resolved_at, r.closed_at,
                                                               r.user_id is null and r.guest_email is null) order by r.id), '[]'::jsonb)
                 from private.support_requests r),
    -- Accounts about which something is open, so that no period ends its records in a copy that does not know.
    'cases', (select coalesce(jsonb_agg(p.id order by p.id), '[]'::jsonb) from public.profiles p where private.case_open(p.id)),
    -- Without the reason, which is a text about a person.
    'decisions', (select coalesce(jsonb_agg(jsonb_build_array(d.id, d.user_id, d.level, d.category, d.made_at, d.ends_at,
                                                              d.over_at, d.over_how, d.told_at) order by d.made_at, d.id), '[]'::jsonb)
                  from public.account_decisions d),
    'hidden', (select coalesce(jsonb_agg(jsonb_build_array(c.id, c.status) order by c.id), '[]'::jsonb)
               from public.comments c where c.status <> 'approved'),
    -- Protected works: which key is in force, and who has used it.
    'keys', (select coalesce(jsonb_agg(jsonb_build_array(k.work_id, k.key_version, k.key_hash is not null) order by k.work_id), '[]'::jsonb)
             from private.work_access_keys k),
    'grants', (select coalesce(jsonb_agg(jsonb_build_array(g.user_id, g.work_id, g.key_version) order by g.work_id, g.user_id), '[]'::jsonb)
               from private.work_access_grants g),
    -- What there is, and what is public of it: numbers and states, never a title.
    'works', (select coalesce(jsonb_agg(jsonb_build_array(w.id, w.status, w.deleted_at is not null, w.access_level,
                                                          coalesce(w.published_version, 0)) order by w.id), '[]'::jsonb)
              from public.works w),
    'chapters', (select coalesce(jsonb_agg(jsonb_build_array(c.id, c.status, c.deleted_at is not null) order by c.id), '[]'::jsonb)
                 from public.work_sections c),
    'collections', (select coalesce(jsonb_agg(jsonb_build_array(c.id, c.status) order by c.id), '[]'::jsonb)
                    from public.collections c)) into v_list;
  v_sha256 := extensions.digest(v_list::text, 'sha256');
  -- Nothing to send only if the newest one that was given out has arrived, too.
  if p_if_changed and s.copy_seq = s.list_seq and s.copy_sha256 = v_sha256
    and s.copied_at > now() - interval '1 day' then
    return null;
  end if;
  -- 'where id': the one row. Supabase refuses a change without a condition when it comes through the API (safeupdate).
  update private.site_settings set list_seq = s.list_seq + 1 where id;
  -- confirmed: the newest copy that is known to have arrived outside. Whoever looks there must find it.
  v_list := v_list || jsonb_build_object('made_at', v_at, 'seq', s.list_seq + 1, 'confirmed', s.copy_seq);
  return jsonb_build_object('sha256', encode(v_sha256, 'hex'), 'seq', s.list_seq + 1,
    'list', v_list || jsonb_build_object('sum', private.list_sum(v_list)));
end;
$$;
create or replace function private.deletion_list()
returns jsonb
language sql
volatile
set search_path = ''
as $$ select private.next_list(false) -> 'list'; $$;

-- For the site's server only: the next list, when something has changed since the newest copy outside or
-- that one is a day old; otherwise null.
create or replace function private.recovery_copy()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_server();
  return private.next_list(true);
end;
$$;
create or replace function public.recovery_copy()
returns jsonb language sql volatile security invoker set search_path = ''
as $$ select private.recovery_copy(); $$;

-- A copy has arrived. Two may be on their way at once: the note only ever goes forward. p_database: which database
-- wrote that list. Two that were restored from the same backup give out the same numbers, so a number alone says
-- nothing (sixth independent review, 2 January 2027, R1). True: this list, or a later one of this very database, is
-- known to have arrived. False: it is not one of its lists, and nothing was changed.
drop function public.recovery_copied(text);
drop function private.recovery_copied(text);
create function private.recovery_copied(p_database uuid, p_seq bigint, p_sha256 text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_server();
  if p_database is null or p_seq is null or p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'Not a receipt.' using errcode = '22023';
  end if;
  -- First the row, so nothing changes between the look and the note.
  perform 1 from private.site_settings s where s.histories[cardinality(s.histories)] = p_database
    and p_seq > s.began[cardinality(s.began)] and p_seq <= s.list_seq for update;
  if not found then
    return false;
  end if;
  update private.site_settings set copy_seq = p_seq, copy_sha256 = decode(p_sha256, 'hex'), copied_at = now()
  where id and p_seq > coalesce(copy_seq, 0);
  return true;
end;
$$;
create function public.recovery_copied(p_database uuid, p_seq bigint, p_sha256 text)
returns boolean language sql volatile security invoker set search_path = ''
as $$ select private.recovery_copied(p_database, p_seq, p_sha256); $$;

-- restored: whatever the backup says about itself (it may come from a database that was closed), it is
-- closed as a restored copy, and a list has to be applied from now on. Twice does no harm.
create or replace function private.recovery_close(p_as text default 'restored')
returns void
language plpgsql
set search_path = ''
as $$
declare
  s private.site_settings;
  v_usage text[];
begin
  if p_as is null or p_as not in ('source', 'restored') then
    raise exception 'source or restored.' using errcode = '22023';
  end if;
  select * into s from private.site_settings for update;
  if p_as = 'source' and s.closed_as = 'restored' then
    raise exception 'This is a restored copy, not the old database.' using errcode = '55000';
  end if;
  select coalesce(array_agg(case when a.grantee = 0 then 'public' else a.grantee::regrole::text end), '{}') into v_usage
  from pg_catalog.pg_namespace n, pg_catalog.aclexplode(coalesce(n.nspacl, pg_catalog.acldefault('n', n.nspowner))) a
  where n.nspname = 'public' and a.privilege_type = 'USAGE'
    and (a.grantee = 0 or a.grantee in ('anon'::regrole, 'authenticated'::regrole));
  revoke usage on schema public from public, anon, authenticated;
  if p_as = 'restored' then
    -- No period ends in a copy until the author has looked and switches it on again.
    update private.site_settings set closed_as = 'restored', retention_enabled = false, reconciled_at = null, jobs_ran_at = null, list_final = null,
      closed_at = case when s.closed_as = 'restored' then s.closed_at else now() end,
      applied_seq = case when s.closed_as = 'restored' then s.applied_seq end,
      applied_sum = case when s.closed_as = 'restored' then s.applied_sum end, expected_policies = null,
      copy_sha256 = null, copied_at = null, copy_seq = null,
      -- Closed before: what was written down then. Open until now: what is there, also nobody. Only if the
      -- rights had gone before anybody looked (usage_unknown), "nobody" says nothing.
      closed_usage = coalesce(s.closed_usage, case when s.closed_at is null and not s.usage_unknown then v_usage else nullif(v_usage, '{}') end);
  elsif s.closed_at is null then
    update private.site_settings set closed_as = 'source', closed_at = now(), jobs_ran_at = null, closed_usage = v_usage;
  end if;
end;
$$;

-- Who may use the schema "public" once this database is open, said by somebody who has looked it up
-- (runbook, section 5 E). Only while it is closed and nobody knows.
create function private.recovery_usage(p_roles text[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_roles is null or array_position(p_roles, null) is not null or not p_roles <@ array['public', 'anon', 'authenticated'] then
    raise exception 'Only public, anon and authenticated; an empty list means nobody.' using errcode = '22023';
  end if;
  update private.site_settings set closed_usage = p_roles, usage_unknown = false where closed_at is not null and closed_usage is null;
  if not found then
    raise exception 'This database is open, or it is known who had it.' using errcode = '55000';
  end if;
end;
$$;

-- A list with entries missing still looks like one. This says that it is whole, as it was written; who
-- wrote it is what the seal around it says (src/lib/recovery/seal.ts, scripts/backup/seal.sh).
create function private.list_sum(p_list jsonb)
returns text language sql immutable set search_path = ''
as $$ select encode(extensions.digest((p_list - 'sum')::text, 'sha256'), 'hex'); $$;

-- Whether one value is what it has to be: id, sum, time, count, flag, text, or one of the words between the
-- strokes; with a question mark it may also be empty. The same rules as in src/lib/recovery/seal.ts.
create function private.list_value(p_kind text, p_value jsonb)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(case
    when right(p_kind, 1) = '?' and jsonb_typeof(p_value) = 'null' then true
    when k.kind = 'flag' then jsonb_typeof(p_value) = 'boolean'
    when k.kind = 'count' then jsonb_typeof(p_value) = 'number' and p_value #>> '{}' ~ '^[0-9]{1,15}$'
    when jsonb_typeof(p_value) <> 'string' then false
    when k.kind = 'id' then p_value #>> '{}' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    when k.kind = 'sum' then p_value #>> '{}' ~ '^[0-9a-f]{64}$'
    when k.kind = 'time' then p_value #>> '{}' ~
        '^[12][0-9]{3}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\.[0-9]{1,6})?(Z|[+-](0[0-9]|1[0-5]):[0-5][0-9])$'
      and pg_input_is_valid(p_value #>> '{}', 'timestamptz')
    when k.kind = 'text' then p_value #>> '{}' <> ''
    else p_value #>> '{}' = any (string_to_array(k.kind, '|'))
  end, false)
  from (select rtrim(p_kind, '?') as kind) k;
$$;

-- What is wrong with a list, or null. Anything that is not exactly a list of this version is refused
-- before something is changed.
create function private.list_fault(p_list jsonb)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_part record;
begin
  if p_list ->> 'format' is distinct from 'gauruh-deletions' then
    return 'This is not a list of deletions.';
  elsif p_list ->> 'version' in ('1', '2') then
    return 'This list was written by a database without migration 32. If that one still exists, apply the missing '
      'migrations there and write its list again. It cannot be used as it is (runbook, section 5 E).';
  -- The number, as in src/lib/recovery/seal.ts, and not a text that looks like it.
  elsif p_list -> 'version' is distinct from '3'::jsonb then
    return 'This list has a version that this database does not know.';
  elsif p_list ->> 'sum' is distinct from private.list_sum(p_list) then
    return 'This list is not as it was written: something was changed or is missing.';
  elsif not (private.list_value('flag', p_list -> 'final') and private.list_value('flag', p_list -> 'deleting')
      and private.list_value('count', p_list -> 'seq') and private.list_value('count?', p_list -> 'confirmed')
      and private.list_value('time', p_list -> 'made_at')
      -- Since migration 33.
      and (not p_list ? 'numbered' or private.list_value('count', p_list -> 'numbered')))
    or jsonb_typeof(p_list -> 'histories') is distinct from 'array' or jsonb_typeof(p_list -> 'began') is distinct from 'array' then
    return 'This list is not complete.';
  elsif (p_list ->> 'seq')::bigint = 0 or (p_list ->> 'confirmed')::bigint >= (p_list ->> 'seq')::bigint
    or jsonb_array_length(p_list -> 'histories') = 0 or jsonb_array_length(p_list -> 'began') <> jsonb_array_length(p_list -> 'histories')
    or exists (select 1 from jsonb_array_elements(p_list -> 'histories') e where not private.list_value('id', e))
    or exists (select 1 from jsonb_array_elements(p_list -> 'began') e where not private.list_value('count', e)) then
    return 'This list is not complete.';
  end if;
  -- What each field of an entry has to be, and how many of the first ones say which thing it is about: such a
  -- thing is there once. Two entries about one would both be applied, in no order (fourth independent review,
  -- 1 January 2027). 0: the entry is a number itself.
  for v_part in select * from (values
      ('records', 2, array['account|comment|reaction|request', 'id', 'time']),
      ('barred', 1, array['sum', 'time']),
      ('silent', 0, array['id']),
      ('terms', 2, array['id', 'text', 'time']),
      ('policies', 2, array['privacy|terms', 'text', 'time', 'time', 'text', 'sum']),
      ('decisions', 1, array['id', 'id', 'count', 'text', 'time', 'time?', 'time?', 'text?', 'time?']),
      -- States this database does not know would be compared with nothing.
      ('hidden', 1, array['id', array_to_string(enum_range(null::public.comment_status), '|')]),
      ('keys', 1, array['id', 'count', 'flag']),
      ('grants', 2, array['id', 'id', 'count']),
      ('works', 1, array['id', array_to_string(enum_range(null::public.work_status), '|'), 'flag',
                         array_to_string(enum_range(null::public.access_level), '|'), 'count']),
      ('chapters', 1, array['id', array_to_string(enum_range(null::public.publish_state), '|'), 'flag']),
      ('collections', 1, array['id', array_to_string(enum_range(null::public.publish_state), '|')]),
      ('waiting', 2, array['account|request', 'id']),
      ('held', 2, array['account|request|case', 'id', 'time?']),
      ('requests', 1, array['id', 'submitted|review|waiting|resolved|closed', 'time?', 'time?', 'flag']),
      ('cases', 0, array['id'])) x(name, which, fields) loop
    if jsonb_typeof(p_list -> v_part.name) is distinct from 'array' then
      return 'This list is not complete.';
    elsif exists (select 1 from jsonb_array_elements(p_list -> v_part.name) e
                  where not case when v_part.which = 0 then private.list_value(v_part.fields[1], e)
                                 when jsonb_typeof(e) <> 'array' then false
                                 when jsonb_array_length(e) <> cardinality(v_part.fields) then false
                                 else (select bool_and(private.list_value(f.kind, e -> (f.n - 1)::integer))
                                       from unnest(v_part.fields) with ordinality f(kind, n)) end)
      or (select count(*) <> count(distinct case v_part.which when 0 then e when 1 then e -> 0 else jsonb_build_array(e -> 0, e -> 1) end)
          from jsonb_array_elements(p_list -> v_part.name) e) then
      return 'This list is damaged.';
    end if;
  end loop;
  -- A request that is finished has the day it was, and only a closed one the day of that.
  if exists (select 1 from jsonb_array_elements(p_list -> 'requests') x
             where (x ->> 1 in ('resolved', 'closed')) <> (x ->> 2 is not null) or (x ->> 1 = 'closed') <> (x ->> 3 is not null)) then
    return 'This list is damaged.';
  end if;
  return null;
end;
$$;

-- As in migration 31, with who says that the old database is lost, and with the works.
drop function private.recovery_reapply(jsonb);
create function private.recovery_reapply(p_list jsonb, p_source_lost boolean default false)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_back jsonb;
  v_archive bigint;
  v_site private.site_settings;
  v_closed timestamptz;
  v_fault text;
  -- As each reader had it: only after the last list of a database that still exists.
  v_exact boolean;
  v_count integer;
begin
  -- One at a time: whoever comes second waits and sees what the first has done.
  select * into v_site from private.site_settings for update;
  v_closed := v_site.closed_at;
  if v_closed is null or v_site.closed_as is distinct from 'restored' then
    raise exception 'Close the restored database first: select private.recovery_close();' using errcode = '55000';
  end if;
  v_fault := private.list_fault(p_list);
  if v_fault is not null then
    raise exception '%', v_fault using errcode = '22023';
  end if;
  -- The databases the backup goes back to are the first ones of the list, in the same order.
  v_count := cardinality(v_site.histories);
  if to_jsonb(v_site.histories) is distinct from
    (select jsonb_agg(h order by n) from jsonb_array_elements(p_list -> 'histories') with ordinality x(h, n) where n <= v_count) then
    raise exception 'This list belongs to another database than the backup.' using errcode = '22023';
  end if;
  -- Written by a copy that went on alone since number b; the backup has b or more: from the other one,
  -- after they had parted. This list knows nothing of what was deleted there.
  if v_site.list_seq >= (p_list -> 'began' ->> v_count)::bigint then
    raise exception 'This backup was made after the database that wrote the list had gone its own way. Use a backup from before, or one of that database.'
      using errcode = '22023';
  end if;
  -- An older list than the backup would leave out what was deleted in between.
  if (p_list ->> 'seq')::bigint <= v_site.list_seq or (p_list ->> 'seq')::bigint < coalesce(v_site.applied_seq, 0)
    or (p_list ->> 'made_at')::timestamptz < greatest(
      (select max(u.created_at) from auth.users u where u.created_at <= v_closed),
      (select max(a.created_at) from public.audit_log a where a.created_at <= v_closed),
      (select max(c.created_at) from public.comments c where c.created_at <= v_closed)) then
    raise exception 'This list is older than the restored data. Use the newest one.' using errcode = '22023';
  end if;
  if (p_list ->> 'seq')::bigint = v_site.applied_seq and p_list ->> 'sum' is distinct from v_site.applied_sum then
    raise exception 'Another list with the same number was applied before. Restore the backup again and find out which one is right.' using errcode = '22023';
  end if;
  v_exact := (p_list -> 'final')::boolean and p_source_lost is not true;
  if not v_exact and p_source_lost is not true then
    raise exception 'This is not the last list of the old database. Close that one and write its last list, or state that it is lost.'
      using errcode = '55000';
  end if;
  -- A version that applied in the backup is on every later list, unchanged. If not, one of them is wrong.
  if exists (select 1 from public.policy_versions v
             where private.policy_line(v) not in (select x from jsonb_array_elements(p_list -> 'policies') x)
               and (v.effective_at <= greatest(
                   (select max(u.created_at) from auth.users u where u.created_at <= v_closed),
                   (select max(a.created_at) from public.audit_log a where a.created_at <= v_closed))
                 or v.policy = 'terms' and exists (select 1 from public.terms_acceptances a where a.version = v.version and a.accepted_at <= v_closed))) then
    raise exception 'A version of the policies that already applied in the backup is not the same on the list. Stop and look.' using errcode = '22023';
  end if;

  insert into private.deletion_records (kind, id, deleted_at)
  select r ->> 0, (r ->> 1)::uuid, (r ->> 2)::timestamptz from jsonb_array_elements(p_list -> 'records') r
  on conflict (kind, id) do nothing;
  select jsonb_object_agg(x.kind, x.left_over) into v_back from private.recovery_left() x;
  select coalesce(max(a.id), 0) into v_archive from private.moderation_archive a;

  -- Help requests stand as they stood last, with the very days: the 12 months run from the final closure, not
  -- from an earlier one that the backup knows. This comes before the accounts, because the deletion of one may be
  -- newer than the list (a note says it, migration 33): then its requests are closed after that, on the day the
  -- account went and as private.support_sender_gone() does it. A request without a sender, which on the list
  -- still has one, was closed in that way when the list was applied before: it stays so (fifth independent
  -- review, 1 January 2027).
  select count(*) into v_count from private.support_requests r join jsonb_array_elements(p_list -> 'requests') x on (x ->> 0)::uuid = r.id
  where private.support_closed_at(r) is not null and ((x ->> 4)::boolean
      or not exists (select 1 from private.deletion_records d where d.kind = 'account' and d.id = r.user_id)
        and (r.user_id is not null or r.guest_email is not null))
    and (x ->> 1 in ('submitted', 'review', 'waiting') or x ->> 1 = 'resolved' and (x ->> 2)::timestamptz > now() - interval '14 days');
  v_back := v_back || jsonb_build_object('requests_reopened', v_count);
  update private.support_requests r
  set status = x ->> 1, resolved_at = (x ->> 2)::timestamptz, closed_at = (x ->> 3)::timestamptz,
      hidden_at = case when x ->> 1 in ('resolved', 'closed') then r.hidden_at end,
      user_id = case when not (x ->> 4)::boolean then r.user_id end
  from jsonb_array_elements(p_list -> 'requests') x
  where r.id = (x ->> 0)::uuid
    and ((x ->> 4)::boolean or r.user_id is not null or r.guest_email is not null)
    and ((r.status, r.resolved_at, r.closed_at) is distinct from (x ->> 1, (x ->> 2)::timestamptz, (x ->> 3)::timestamptz)
      or (x ->> 4)::boolean and r.user_id is not null);
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('requests_corrected', v_count);
  update private.support_requests r
  set user_id = null, status = 'closed', resolved_at = coalesce(r.resolved_at, d.deleted_at),
      closed_at = coalesce(r.closed_at, least(r.resolved_at + interval '14 days', d.deleted_at))
  from private.deletion_records d where d.kind = 'account' and d.id = r.user_id;
  delete from public.comments c using private.deletion_records d where d.kind = 'comment' and d.id = c.id;
  delete from public.reactions r using private.deletion_records d
    where d.kind = 'reaction' and d.id in (r.recovery_id, r.shown_as);
  delete from private.support_requests r using private.deletion_records d where d.kind = 'request' and d.id = r.id;
  delete from auth.users u using private.deletion_records d where d.kind = 'account' and d.id = u.id;
  -- The case records of those accounts were made when they were really deleted; 90 days ran from then.
  delete from private.moderation_archive a where a.id > v_archive;

  -- Decisions: as they stood last. One made after the backup comes back without its reason.
  update public.account_decisions d
  set level = (x ->> 2)::smallint, ends_at = (x ->> 5)::timestamptz, over_at = (x ->> 6)::timestamptz,
      over_how = x ->> 7, told_at = (x ->> 8)::timestamptz
  from jsonb_array_elements(p_list -> 'decisions') x
  where d.id = (x ->> 0)::uuid
    and (d.level, d.ends_at, d.over_at, d.over_how, d.told_at)
      is distinct from ((x ->> 2)::smallint, (x ->> 5)::timestamptz, (x ->> 6)::timestamptz, x ->> 7, (x ->> 8)::timestamptz);
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('decisions_changed', v_count);
  with made as (
    insert into public.account_decisions (id, user_id, level, category, reason, made_at, ends_at, over_at, over_how, told_at)
    select (x ->> 0)::uuid, (x ->> 1)::uuid, (x ->> 2)::smallint, x ->> 3,
           'The written reason was lost when the website was restored from a backup. Help & Support can tell you more. · '
           'जगेडा प्रतिलिपिबाट वेबसाइट फिर्ता ल्याउँदा लेखिएको कारण हरायो। थप जानकारीका लागि सहायता केन्द्रमा सम्पर्क गर्नुहोस्।',
           (x ->> 4)::timestamptz, (x ->> 5)::timestamptz, (x ->> 6)::timestamptz, x ->> 7, (x ->> 8)::timestamptz
    from jsonb_array_elements(p_list -> 'decisions') x
    where exists (select 1 from public.profiles p where p.id = (x ->> 1)::uuid)
    on conflict (id) do nothing returning id, made_at, level)
  insert into private.decision_events (decision_id, at, what, level, note)
  select m.id, m.made_at, 'made', m.level, 'From the list after a restore; the written reason is lost.' from made m;
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('decisions_added', v_count);

  -- Hidden after the backup: not public again. One that was shown again since then stays hidden until
  -- the author looks at it.
  update public.comments c set status = (x ->> 1)::public.comment_status
  from jsonb_array_elements(p_list -> 'hidden') x where c.id = (x ->> 0)::uuid and c.status = 'approved';
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('comments_hidden', v_count);

  -- What was really accepted, with its own time, and only versions this database knows. The others are
  -- asked for again.
  insert into public.terms_acceptances (user_id, version, accepted_at)
  select (x ->> 0)::uuid, x ->> 1, (x ->> 2)::timestamptz from jsonb_array_elements(p_list -> 'terms') x
  where exists (select 1 from public.profiles p where p.id = (x ->> 0)::uuid)
    and exists (select 1 from public.policy_versions v where v.policy = 'terms' and v.version = x ->> 1
                and v.effective_at <= (x ->> 2)::timestamptz)
  on conflict do nothing;
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('terms_added', v_count);

  -- Works. Gone for good since the backup: into the Trash, never deleted here, but without what readers
  -- wrote, which went with the work. Withdrawn, put in the Trash or protected: the same again. What the
  -- backup keeps closed and the list calls public stays closed until the author looks. What was to appear by
  -- itself does not: the list does not say when, so the author sets the time again.
  delete from public.comments c where not exists (
    select 1 from jsonb_array_elements(p_list -> 'works') x where (x ->> 0)::uuid = c.work_id);
  delete from private.comment_gaps g where not exists (
    select 1 from jsonb_array_elements(p_list -> 'works') x where (x ->> 0)::uuid = g.work_id);
  delete from public.reactions r where not exists (
    select 1 from jsonb_array_elements(p_list -> 'works') x where (x ->> 0)::uuid = r.work_id);
  update public.works w set status = 'draft', scheduled_for = null, deleted_at = coalesce(w.deleted_at, now())
  where not exists (select 1 from jsonb_array_elements(p_list -> 'works') x where (x ->> 0)::uuid = w.id)
    and (w.status <> 'draft' or w.deleted_at is null);
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('works_gone', v_count);
  update public.works w set status = 'draft', scheduled_for = null,
    deleted_at = case when (x ->> 2)::boolean then coalesce(w.deleted_at, now()) else w.deleted_at end
  from jsonb_array_elements(p_list -> 'works') x
  where (x ->> 0)::uuid = w.id
    and (w.status = 'published' and x ->> 1 <> 'published'
      or w.status = 'scheduled'
      or w.deleted_at is null and (x ->> 2)::boolean);
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('works_withdrawn', v_count);
  update public.works w set access_level = 'protected'
  from jsonb_array_elements(p_list -> 'works') x
  where (x ->> 0)::uuid = w.id and w.access_level = 'public' and x ->> 3 <> 'public';
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('works_protected', v_count);
  -- Public in both, but published again since the backup: the older words are back. The author decides.
  select count(*) into v_count from public.works w join jsonb_array_elements(p_list -> 'works') x on (x ->> 0)::uuid = w.id
  where w.status = 'published' and w.deleted_at is null and (x ->> 4)::integer > coalesce(w.published_version, 0);
  v_back := v_back || jsonb_build_object('works_older', v_count);
  update public.work_sections c set status = 'draft',
    deleted_at = case when y.gone then coalesce(c.deleted_at, now()) else c.deleted_at end
  from (select o.id, coalesce((x ->> 2)::boolean, true) as gone, x ->> 1 as status
        from public.work_sections o left join jsonb_array_elements(p_list -> 'chapters') x on (x ->> 0)::uuid = o.id) y
  where y.id = c.id and (c.status = 'published' and (y.gone or y.status <> 'published') or c.deleted_at is null and y.gone);
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('chapters_withdrawn', v_count);
  update public.collections c set status = 'draft'
  where c.status = 'published' and not exists (
    select 1 from jsonb_array_elements(p_list -> 'collections') x where (x ->> 0)::uuid = c.id and x ->> 1 = 'published');
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('collections_withdrawn', v_count);
  -- Policies, both ways. Withdrawn since the backup, or published again with another text or day: the old
  -- one goes, with its notices, as when it was withdrawn. Published since: only the texts can bring it back,
  -- and until then the copy stays closed.
  with gone as (
    delete from public.policy_versions v
    where private.policy_line(v) not in (select x from jsonb_array_elements(p_list -> 'policies') x)
    returning v.policy, v.version
  ), notices as (
    delete from public.notifications n using gone g
    where n.kind = 'policy' and n.detail @> jsonb_build_object('policy', g.policy, 'version', g.version)
  )
  select count(*) into v_count from gone;
  v_back := v_back || jsonb_build_object('policies_withdrawn', v_count);
  select count(*) into v_count from jsonb_array_elements(p_list -> 'policies') x
  where not exists (select 1 from public.policy_versions v where private.policy_line(v) = x);
  v_back := v_back || jsonb_build_object('policies_missing', v_count);

  -- Protected works: a key that was changed or withdrawn since then opens nothing any more (the author
  -- sets a new one), and only who still had access keeps it.
  update private.work_access_keys k set key_hash = null, key_version = greatest(k.key_version, (x ->> 1)::integer)
  from jsonb_array_elements(p_list -> 'keys') x
  where k.work_id = (x ->> 0)::uuid and k.key_hash is not null
    and (k.key_version <> (x ->> 1)::integer or not (x ->> 2)::boolean);
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('keys_withdrawn', v_count);
  delete from private.work_access_grants g
  where not exists (select 1 from jsonb_array_elements(p_list -> 'grants') x
                    where (x ->> 0)::uuid = g.user_id and (x ->> 1)::uuid = g.work_id
                      and (x ->> 2)::integer = g.key_version);
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('grants_ended', v_count);

  -- Reply emails. After the last list of a database that still exists: exactly as each reader had it. If
  -- it is lost, somebody may have switched them off after the list was written: off for everybody, and a
  -- notice. That depends on what was said when the list was applied, never on what it says about itself.
  if v_exact then
    delete from public.notifications n where n.kind = 'emails_off' and n.created_at >= v_closed;
    update public.profile_settings s set reply_emails = not ((p_list -> 'silent') ? s.user_id::text)
    where s.reply_emails = ((p_list -> 'silent') ? s.user_id::text);
    get diagnostics v_count = row_count;
    v_back := v_back || jsonb_build_object('emails_corrected', v_count);
  else
    with off as (
      update public.profile_settings s set reply_emails = false where s.reply_emails returning s.user_id)
    insert into public.notifications (user_id, kind)
    select o.user_id, 'emails_off' from off o
    where not (p_list -> 'silent') ? o.user_id::text
      and not exists (select 1 from public.user_roles r where r.user_id = o.user_id and r.role = 'admin');
    get diagnostics v_count = row_count;
    v_back := v_back || jsonb_build_object('emails_off', v_count);
  end if;

  -- Exactly the marks of the list: none that has been lifted since, none with a new period. A mark that
  -- stays is not made anew: a suspended account that hangs on it would be free otherwise.
  delete from private.barred_emails b
  where not exists (select 1 from jsonb_array_elements(p_list -> 'barred') l where decode(l ->> 0, 'hex') = b.mark);
  insert into private.barred_emails (mark, expires_at)
  select decode(l ->> 0, 'hex'), (l ->> 1)::timestamptz from jsonb_array_elements(p_list -> 'barred') l
  where (l ->> 1)::timestamptz > now()
  on conflict (mark) do update set expires_at = excluded.expires_at;

  -- Emails of the time before the backup are not sent again, and everybody signs in anew.
  update private.outbox o set done_at = now(), outcome = 'expired' where o.done_at is null;
  delete from private.support_keys;
  if to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions';
  end if;

  -- No period ends here: that would be a new decision, on what the backup knows, which may be out of date.
  -- What the list knows better is put right or kept out of every later run.
  -- Kept back since an earlier restore: as on the list, which is newer than the backup. What the backup has
  -- and the list has not was settled there.
  delete from private.recovery_doubts;
  insert into private.recovery_doubts (kind, id, until)
  select x ->> 0, (x ->> 1)::uuid, (x ->> 2)::timestamptz from jsonb_array_elements(p_list -> 'held') x
  where case x ->> 0 when 'request' then exists (select 1 from private.support_requests r where r.id = (x ->> 1)::uuid)
                     else exists (select 1 from auth.users u where u.id = (x ->> 1)::uuid) end;
  insert into private.recovery_doubts as d (kind, id, until)
  select x.kind, x.id, case when (p_list -> 'waiting') @> jsonb_build_array(jsonb_build_array(x.kind, x.id)) then now() + x.again end
  from (select 'account' as kind, u.id, private.kept_for('unconfirmed') as again from auth.users u
          where u.email_confirmed_at is null and u.last_sign_in_at is null
        union all select 'request', r.id, private.kept_for('support_unconfirmed') from private.support_requests r
          where r.confirmed_at is null and r.guest_email is not null) x
  -- Still waiting on the last list of a database that still exists: known, and the period simply goes on.
  where not v_exact or not (p_list -> 'waiting') @> jsonb_build_array(jsonb_build_array(x.kind, x.id))
  -- The longer one counts, and one without an end before all others.
  on conflict (kind, id) do update set until = case when d.until is not null and excluded.until is not null then greatest(d.until, excluded.until) end;
  insert into private.recovery_doubts (kind, id)
  select 'case', p.id from public.profiles p where (p_list -> 'cases') ? p.id::text and not private.case_open(p.id)
  on conflict (kind, id) do nothing;
  select count(*) into v_count from private.recovery_doubts d where d.until is null or d.until > now();
  v_back := v_back || jsonb_build_object('held', v_count, 'deleting_was_on', p_list -> 'deleting');

  if exists (select 1 from private.recovery_left() x where x.left_over > 0) then
    raise exception 'Something on the list is still there.' using errcode = '55000';
  end if;
  -- Whichever step was left out before: no period ends in this copy.
  update private.site_settings set retention_enabled = false, reconciled_at = now(), list_final = v_exact, applied_seq = (p_list ->> 'seq')::bigint,
    applied_sum = p_list ->> 'sum', expected_policies = p_list -> 'policies',
    began = array(select b::bigint from jsonb_array_elements_text(p_list -> 'began') with ordinality x(b, n) order by n),
    histories = array(select h::uuid from jsonb_array_elements_text(p_list -> 'histories') with ordinality x(h, n) order by n);
  return v_back;
end;
$$;

-- What is not as on the list about the policies, or null: missing, with other words, or one too many. Such a
-- copy does not open.
create function private.policies_fault()
returns text
language sql
stable
set search_path = ''
as $$
  select 'The policies are not as on the list. ' || concat_ws(' ', 'Put back first (private.policies_put_back): ' || o.missing || '.',
    'Not on the list: ' || o.extra || '. Apply the list once more.')
  from (select
      (select string_agg((x ->> 0) || ' ' || (x ->> 1), ', ' order by x ->> 0, x ->> 1) from jsonb_array_elements(s.expected_policies) x
       where not exists (select 1 from public.policy_versions v where private.policy_line(v) = x)) as missing,
      (select string_agg(v.policy || ' ' || v.version, ', ' order by v.policy, v.version) from public.policy_versions v
       where s.expected_policies is not null and private.policy_line(v) not in (select x from jsonb_array_elements(s.expected_policies) x)) as extra
    from private.site_settings s) o
  where o.missing is not null or o.extra is not null;
$$;
-- Puts missing versions back, in a closed copy after its list was applied: the words from policies.json
-- (scripts/backup/deletion-list.sh writes it beside every list), or from a file of the same form, and the
-- times and the kind of change from the list. Only words that are exactly those that were published. Says
-- how many. Nobody is told again and no acceptance is written down.
create function private.policies_put_back(p_versions jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  s private.site_settings;
  v_count integer;
begin
  select * into s from private.site_settings for update;
  if s.closed_as is distinct from 'restored' or s.expected_policies is null then
    raise exception 'Only in a closed copy to which the list was applied.' using errcode = '55000';
  elsif jsonb_typeof(p_versions) is distinct from 'array' then
    raise exception 'Not a list of versions.' using errcode = '22023';
  end if;
  insert into public.policy_versions (policy, version, change, urgent_reason, summary_en, summary_ne, text_en, text_ne, published_at, effective_at)
  select distinct on (x ->> 0, x ->> 1) x ->> 0, x ->> 1, x ->> 4, v ->> 'urgent_reason', v ->> 'summary_en', v ->> 'summary_ne', v ->> 'text_en', v ->> 'text_ne',
    (x ->> 3)::timestamptz, (x ->> 2)::timestamptz
  from jsonb_array_elements(s.expected_policies) x join jsonb_array_elements(p_versions) v
    on v ->> 'policy' = x ->> 0 and v ->> 'version' = x ->> 1
      and private.policy_sum(v ->> 'text_en', v ->> 'text_ne', v ->> 'summary_en', v ->> 'summary_ne', v ->> 'urgent_reason') = x ->> 5
  where not exists (select 1 from public.policy_versions o where o.policy = x ->> 0 and o.version = x ->> 1);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- The same must be said again here: a copy to which the list was applied as if the old database still
-- existed does not open as a lost one, nor the other way round. From now on it has a history of its own.
create or replace function private.recovery_open(p_source_lost boolean default false)
returns void
language plpgsql
set search_path = ''
as $$
declare
  s private.site_settings;
  v_role text;
  v_fault text;
begin
  select * into s from private.site_settings for update;
  -- Open already: nobody gets anything by asking twice.
  if s.closed_at is null then
    return;
  end if;
  if s.closed_as is distinct from 'source' then
    if s.reconciled_at is null or s.reconciled_at < s.closed_at or s.list_final is null then
      raise exception 'The list of deletions has not been applied. The database stays closed.' using errcode = '55000';
    elsif s.list_final and p_source_lost is true then
      raise exception 'The list was applied as if the old database still existed. Apply it again and state that it is lost.'
        using errcode = '55000';
    elsif not s.list_final and p_source_lost is not true then
      raise exception 'This is not the last list of the old database. Close that one and write its last list, or state that it is lost.'
        using errcode = '55000';
    end if;
  end if;
  if exists (select 1 from private.recovery_left() x where x.left_over > 0) then
    raise exception 'Something on the list is still there. The database stays closed.' using errcode = '55000';
  end if;
  -- Looked at now, not when the list was applied, and nobody can add one until this is done.
  lock table public.policy_versions in share row exclusive mode;
  v_fault := private.policies_fault();
  if v_fault is not null then
    raise exception '%', v_fault using errcode = '55000';
  end if;
  if s.closed_usage is null then
    raise exception 'It is not known who could use the schema "public" before this database was closed. Look it up and say it: select private.recovery_usage(array[...]);'
      using errcode = '55000';
  end if;
  -- Exactly who had it before; also nobody.
  foreach v_role in array s.closed_usage loop
    execute 'grant usage on schema public to ' || case when v_role = 'public' then 'public' else quote_ident(v_role) end;
  end loop;
  if s.closed_as = 'restored' then
    update private.site_settings set retention_enabled = false, histories = s.histories || gen_random_uuid(),
      began = s.began || greatest(s.list_seq, s.applied_seq),
      list_seq = greatest(s.list_seq, s.applied_seq), applied_seq = null, applied_sum = null, expected_policies = null, list_final = null;
  end if;
  update private.site_settings set closed_at = null, closed_as = null, closed_usage = null;
end;
$$;

-- As in migration 30, but it waits for nobody who writes a list (fifth independent review, question 5: one of
-- the two was broken off, and did its work a minute later).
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
  -- Never waited for: whoever writes a list or a note holds this row and may wait for one that has just been
  -- deleted above. If it is held now, the next run writes the time.
  update private.site_settings s set jobs_ran_at = now()
  where s.ctid = (select x.ctid from private.site_settings x
                  where x.jobs_ran_at is null or x.jobs_ran_at < now() - interval '10 minutes' for update skip locked);
  return jsonb_build_object('told', v_told, 'deleting', v_on, 'retention', v_due);
end;
$$;

-- ── 7. Who may call what ──────────────────────────────────────────────────────────────────
revoke all on function private.next_list(boolean), private.list_sum(jsonb), private.list_fault(jsonb), private.list_value(text, jsonb), private.settle_doubts(),
  private.recovery_copied(uuid, bigint, text),
  private.recovery_reapply(jsonb, boolean), private.in_doubt(text, uuid), private.policy_sum(text, text, text, text, text), private.policy_line(public.policy_versions),
  private.policies_fault(), private.policies_put_back(jsonb), private.recovery_usage(text[])
from public, anon, authenticated, service_role;
grant execute on function private.recovery_copied(uuid, bigint, text) to anon;
revoke all on function public.recovery_copied(uuid, bigint, text) from public, anon, authenticated;
grant execute on function public.recovery_copied(uuid, bigint, text) to anon;
