-- Phase 6 · migration 15: first-party visitor analytics (owner-approved 2026-12-13; plan
-- docs/plans/phase-6-plan.md, decisions D1–D7 and the binding amendments A1–A8 in section 13).
--
-- What is stored: daily aggregates only (views, visitor-days and estimated reads per page kind,
-- interface language, work or collection; referrer host names; site visitor-days). Kept 25
-- months (D4), in Asia/Kathmandu days (D5).
--
-- How visitors are told apart for one day: the server (`/v`) sends a pre-hash, HMAC-SHA-256 of
-- the IP address and user agent keyed with a server-only secret (A4); this database never
-- receives an IP address, a user agent, an account id or the secret. Here the pre-hash is
-- combined with the day's random salt (created here, never leaving the database) into the
-- day's visitor identifier, used only to count a visitor once per day and per work. Salts and
-- identifiers are deleted after 2 days, enforced without traffic (the nightly Backup job and the
-- dashboard purge too), and are excluded from every backup (scripts/backup/dump-db.sh).
--
-- Protected works (D3, A3): a landing-page view counts like any public view; a read, or a view of
-- the protected text, counts only when the caller may read the work now (a current grant,
-- checked with the caller's own JWT). The caller's id is used for that check only.
--
-- Everything is in the private schema (no Data API access). Visitors can execute exactly one
-- function, public.record_visit (an invoker wrapper); the reading functions refuse anyone but
-- the administrator with MFA (aal2).
--
-- Forward-only; one transaction. Recovery: drop the new objects; nothing existing changes.

-- ── 0. Preconditions ──────────────────────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pgcrypto') then
    raise exception 'pgcrypto is required (random salts and SHA-256).';
  end if;
  if to_regprocedure('private.can_read_work(uuid)') is null then
    raise exception 'Migration 14 (protected works) must be applied first.';
  end if;
  if to_regclass('private.analytics_daily') is not null then
    raise exception 'Migration 15 has already been applied.';
  end if;
end;
$$;

-- ── 1. Tables (private; RLS on, no policies, no privileges for API roles) ─────────────────

-- One random salt per Kathmandu day. Deleted after 2 days; never backed up.
create table private.analytics_salts (
  day date primary key,
  salt bytea not null default extensions.gen_random_bytes(32) check (octet_length(salt) = 32),
  created_at timestamptz not null default now()
);

-- The day's visitor identifiers: SHA-256(salt || pre-hash). Deleted after 2 days; never backed up.
-- `events` enforces the per-visitor daily cap.
create table private.analytics_visitors (
  day date not null,
  visitor bytea not null check (octet_length(visitor) = 32),
  events integer not null default 0 check (events >= 0),
  primary key (day, visitor)
);

-- First view and estimated read of a work by a visitor on a day (visitor-days per work; a read
-- counted once). Deleted after 2 days; never backed up.
create table private.analytics_visitor_works (
  day date not null,
  visitor bytea not null check (octet_length(visitor) = 32),
  work_id uuid not null,
  has_read boolean not null default false,
  primary key (day, visitor, work_id)
);

-- Daily aggregates. A permanently deleted work or collection takes its rows with it.
create table private.analytics_daily (
  day date not null,
  page_kind text not null
    check (page_kind in ('home', 'listing', 'work', 'chapter', 'collection', 'search', 'reading')),
  locale text not null check (locale in ('ne', 'en')),
  work_id uuid references public.works (id) on delete cascade,
  collection_id uuid references public.collections (id) on delete cascade,
  views integer not null default 0 check (views >= 0),
  visitor_days integer not null default 0 check (visitor_days >= 0),
  reads integer not null default 0 check (reads >= 0),
  constraint analytics_daily_target check (
    (page_kind in ('work', 'chapter', 'reading') and work_id is not null and collection_id is null)
    or (page_kind = 'collection' and collection_id is not null and work_id is null)
    or (page_kind in ('home', 'listing', 'search') and work_id is null and collection_id is null)
  ),
  constraint analytics_daily_key unique nulls not distinct (day, page_kind, locale, work_id, collection_id)
);
create index analytics_daily_work_idx on private.analytics_daily (work_id, day)
  where work_id is not null;
create index analytics_daily_collection_idx on private.analytics_daily (collection_id, day)
  where collection_id is not null;

-- Site-wide visitor-days per day, and the day's total of recorded events (the ceiling).
create table private.analytics_site_daily (
  day date primary key,
  visitor_days integer not null default 0 check (visitor_days >= 0),
  events integer not null default 0 check (events >= 0)
);

-- Referring sites: host names only (never a path or query). After the day ends, hosts with fewer
-- than 5 views are merged into "other".
create table private.analytics_referrers_daily (
  day date not null,
  host text not null check (host ~ '^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$'),
  views integer not null default 0 check (views >= 0),
  primary key (day, host)
);

alter table private.analytics_salts enable row level security;
alter table private.analytics_visitors enable row level security;
alter table private.analytics_visitor_works enable row level security;
alter table private.analytics_daily enable row level security;
alter table private.analytics_site_daily enable row level security;
alter table private.analytics_referrers_daily enable row level security;
revoke all on private.analytics_salts, private.analytics_visitors,
  private.analytics_visitor_works, private.analytics_daily, private.analytics_site_daily,
  private.analytics_referrers_daily from public, anon, authenticated;

-- ── 2. Days and expiry ────────────────────────────────────────────────────────────────────

create function private.analytics_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Kathmandu')::date; $$;

-- Deletes salts and identifiers older than yesterday (kept at most 2 days), aggregates older than
-- 25 months, and merges small referrer hosts of finished days into "other". Called by
-- record_visit on a new day, by the dashboard, and by the nightly Backup job before it dumps, so
-- expiry does not depend on visits.
create function private.analytics_purge()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.analytics_today();
  v_oldest date := (private.analytics_today() - interval '25 months')::date;
begin
  delete from private.analytics_salts where day < v_today - 1;
  delete from private.analytics_visitors where day < v_today - 1;
  delete from private.analytics_visitor_works where day < v_today - 1;
  delete from private.analytics_daily where day < v_oldest;
  delete from private.analytics_site_daily where day < v_oldest;
  delete from private.analytics_referrers_daily where day < v_oldest;

  with small as (
    delete from private.analytics_referrers_daily r
    where r.day < v_today and r.host <> 'other' and r.views < 5
    returning r.day, r.views
  )
  insert into private.analytics_referrers_daily as t (day, host, views)
  select s.day, 'other', sum(s.views)::integer from small s group by s.day
  on conflict (day, host) do update set views = t.views + excluded.views;
end;
$$;

-- ── 3. Recording ──────────────────────────────────────────────────────────────────────────

-- All recorded events per day: bounds storage if the open endpoint is abused (salts and
-- identifiers stay under about 400,000 rows); the dashboard reports a day that reached it.
create function private.analytics_daily_ceiling()
returns integer
language sql
immutable
set search_path = ''
as $$ select 200000; $$;

-- Records one event. Anything malformed, unknown, unlisted or not allowed is ignored without an
-- error (the endpoint is open; an error would only help probing).
create function private.record_visit(
  p_prehash text,
  p_event text,
  p_page_kind text,
  p_locale text,
  p_work_id uuid,
  p_collection_id uuid,
  p_referrer_host text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := private.analytics_today();
  -- A visitor's events per day (plan section 3).
  v_per_visitor constant integer := 300;
  v_salt bytea;
  v_visitor bytea;
  v_events integer;
  v_first_work boolean := false;
  v_rows integer;
  v_host text;
begin
  -- Shape.
  if not coalesce(p_prehash ~ '^[0-9a-f]{64}$', false)
     or not coalesce(p_event in ('view', 'read'), false)
     or not coalesce(p_locale in ('ne', 'en'), false)
     or not coalesce(p_page_kind in ('home', 'listing', 'work', 'chapter', 'collection', 'search', 'reading'), false)
     or (p_event = 'read' and p_page_kind not in ('work', 'chapter', 'reading')) then
    return;
  end if;

  -- Target: listed, of the right kind; protected text only for a reader who may read it now.
  if p_page_kind in ('work', 'chapter', 'reading') then
    if p_work_id is null or p_collection_id is not null or not private.is_work_public(p_work_id) then
      return;
    end if;
    if (p_page_kind <> 'work' or p_event = 'read')
       and not exists (select 1 from public.works w
                       where w.id = p_work_id and w.access_level = 'public')
       and not private.can_read_work(p_work_id) then
      return;
    end if;
  elsif p_page_kind = 'collection' then
    if p_collection_id is null or p_work_id is not null
       or not private.is_collection_public(p_collection_id) then
      return;
    end if;
  elsif p_work_id is not null or p_collection_id is not null then
    return;
  end if;

  -- The day's ceiling.
  insert into private.analytics_site_daily as d (day, events) values (v_day, 1)
  on conflict (day) do update set events = d.events + 1
  returning d.events into v_events;
  if v_events > private.analytics_daily_ceiling() then
    return;
  end if;

  -- The day's salt (a new day also purges what has expired).
  select s.salt into v_salt from private.analytics_salts s where s.day = v_day;
  if v_salt is null then
    perform private.analytics_purge();
    insert into private.analytics_salts (day) values (v_day) on conflict (day) do nothing;
    select s.salt into v_salt from private.analytics_salts s where s.day = v_day;
  end if;
  v_visitor := extensions.digest(v_salt || decode(p_prehash, 'hex'), 'sha256');

  -- The visitor's cap, and site visitor-days.
  insert into private.analytics_visitors as v (day, visitor, events) values (v_day, v_visitor, 1)
  on conflict (day, visitor) do update set events = v.events + 1
  returning v.events into v_events;
  if v_events > v_per_visitor then
    return;
  end if;
  if v_events = 1 then
    update private.analytics_site_daily set visitor_days = visitor_days + 1 where day = v_day;
  end if;

  -- The work: first of the day for this visitor; an estimated read counted once.
  if p_work_id is not null then
    insert into private.analytics_visitor_works (day, visitor, work_id)
    values (v_day, v_visitor, p_work_id)
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_first_work := v_rows = 1;
    if p_event = 'read' then
      update private.analytics_visitor_works set has_read = true
      where day = v_day and visitor = v_visitor and work_id = p_work_id and not has_read;
      get diagnostics v_rows = row_count;
      if v_rows = 0 then
        return;
      end if;
    end if;
  end if;

  insert into private.analytics_daily as a
    (day, page_kind, locale, work_id, collection_id, views, visitor_days, reads)
  values (
    v_day, p_page_kind, p_locale, p_work_id, p_collection_id,
    case when p_event = 'view' then 1 else 0 end,
    case when v_first_work then 1 else 0 end,
    case when p_event = 'read' then 1 else 0 end
  )
  on conflict on constraint analytics_daily_key do update
    set views = a.views + excluded.views,
        visitor_days = a.visitor_days + excluded.visitor_days,
        reads = a.reads + excluded.reads;

  -- The referring site: a host name; an address literal, an invalid name or a new host beyond
  -- 200 a day is recorded as "other".
  if p_event = 'view' and p_referrer_host is not null then
    v_host := lower(left(p_referrer_host, 253));
    if v_host !~ '^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$' or v_host ~ '^[0-9.]+$'
       or (not exists (select 1 from private.analytics_referrers_daily r
                       where r.day = v_day and r.host = v_host)
           and (select count(*) from private.analytics_referrers_daily r where r.day = v_day) >= 200) then
      v_host := 'other';
    end if;
    insert into private.analytics_referrers_daily as r (day, host, views) values (v_day, v_host, 1)
    on conflict (day, host) do update set views = r.views + 1;
  end if;
end;
$$;

create function public.record_visit(
  p_prehash text,
  p_event text,
  p_page_kind text,
  p_locale text,
  p_work_id uuid default null,
  p_collection_id uuid default null,
  p_referrer_host text default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.record_visit(p_prehash, p_event, p_page_kind, p_locale, p_work_id,
                              p_collection_id, p_referrer_host);
$$;

-- ── 4. Reading (administrator with MFA only) ──────────────────────────────────────────────

create function private.analytics_check(p_from date, p_to date)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not coalesce(private.is_admin_aal2(), false) then
    raise exception 'Only the administrator (with two-step sign-in) can read analytics.'
      using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 800 then
    raise exception 'Choose a period of at most 800 days.' using errcode = '22023';
  end if;
end;
$$;

-- Per day: views, estimated reads, and site visitor-days (zero-filled).
create function private.analytics_days(p_from date, p_to date)
returns table (day date, views bigint, reads bigint, visitor_days bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.analytics_check(p_from, p_to);
  return query
    select g.d,
           coalesce((select sum(a.views) from private.analytics_daily a where a.day = g.d), 0)::bigint,
           coalesce((select sum(a.reads) from private.analytics_daily a where a.day = g.d), 0)::bigint,
           coalesce((select s.visitor_days from private.analytics_site_daily s where s.day = g.d), 0)::bigint
    from (select t::date as d
          from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as t) as g
    order by 1;
end;
$$;

-- Per work over the period: views, visitor-days, estimated reads.
create function private.analytics_works(p_from date, p_to date)
returns table (work_id uuid, views bigint, visitor_days bigint, reads bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.analytics_check(p_from, p_to);
  return query
    select a.work_id, sum(a.views)::bigint, sum(a.visitor_days)::bigint, sum(a.reads)::bigint
    from private.analytics_daily a
    where a.work_id is not null and a.day between p_from and p_to
    group by a.work_id;
end;
$$;

-- One work per day (zero-filled).
create function private.analytics_work_days(p_work_id uuid, p_from date, p_to date)
returns table (day date, views bigint, visitor_days bigint, reads bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.analytics_check(p_from, p_to);
  return query
    select g.d,
           coalesce(sum(a.views), 0)::bigint,
           coalesce(sum(a.visitor_days), 0)::bigint,
           coalesce(sum(a.reads), 0)::bigint
    from (select t::date as d
          from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as t) as g
    left join private.analytics_daily a on a.day = g.d and a.work_id = p_work_id
    group by g.d
    order by 1;
end;
$$;

-- Views per page kind and interface language, and per collection.
create function private.analytics_pages(p_from date, p_to date)
returns table (page_kind text, locale text, collection_id uuid, views bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.analytics_check(p_from, p_to);
  return query
    select a.page_kind, a.locale, a.collection_id, sum(a.views)::bigint
    from private.analytics_daily a
    where a.day between p_from and p_to
    group by a.page_kind, a.locale, a.collection_id;
end;
$$;

-- Referring hosts over the period.
create function private.analytics_referrers(p_from date, p_to date)
returns table (host text, views bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.analytics_check(p_from, p_to);
  return query
    select r.host, sum(r.views)::bigint
    from private.analytics_referrers_daily r
    where r.day between p_from and p_to
    group by r.host;
end;
$$;

-- Expiry and size, for the dashboard (A4, A7). `oldest_salt` is the oldest salt found when the
-- dashboard was opened, before this call purges (an expired one means expiry had not run: the
-- dashboard warns); the other figures are after the purge. So opening the dashboard also
-- enforces expiry.
create function private.analytics_health()
returns table (
  today date,
  oldest_salt date,
  salt_days integer,
  visitor_rows bigint,
  ceiling_days integer,
  total_bytes bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.analytics_today();
  v_oldest date;
begin
  perform private.analytics_check(v_today, v_today);
  select min(s.day) into v_oldest from private.analytics_salts s;
  perform private.analytics_purge();
  return query
    select v_today,
           v_oldest,
           (select count(*)::integer from private.analytics_salts),
           (select count(*) from private.analytics_visitors),
           (select count(*)::integer from private.analytics_site_daily d
             where d.events > private.analytics_daily_ceiling()),
           (select sum(pg_catalog.pg_total_relation_size(c.oid))::bigint
              from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'private' and c.relkind = 'r' and c.relname like 'analytics\_%');
end;
$$;

-- Invoker wrappers in public (the only definer function in public stays the auth hook).
create function public.analytics_days(p_from date, p_to date)
returns table (day date, views bigint, reads bigint, visitor_days bigint)
language sql stable security invoker set search_path = ''
as $$ select * from private.analytics_days(p_from, p_to); $$;

create function public.analytics_works(p_from date, p_to date)
returns table (work_id uuid, views bigint, visitor_days bigint, reads bigint)
language sql stable security invoker set search_path = ''
as $$ select * from private.analytics_works(p_from, p_to); $$;

create function public.analytics_work_days(p_work_id uuid, p_from date, p_to date)
returns table (day date, views bigint, visitor_days bigint, reads bigint)
language sql stable security invoker set search_path = ''
as $$ select * from private.analytics_work_days(p_work_id, p_from, p_to); $$;

create function public.analytics_pages(p_from date, p_to date)
returns table (page_kind text, locale text, collection_id uuid, views bigint)
language sql stable security invoker set search_path = ''
as $$ select * from private.analytics_pages(p_from, p_to); $$;

create function public.analytics_referrers(p_from date, p_to date)
returns table (host text, views bigint)
language sql stable security invoker set search_path = ''
as $$ select * from private.analytics_referrers(p_from, p_to); $$;

create function public.analytics_health()
returns table (
  today date, oldest_salt date, salt_days integer, visitor_rows bigint, ceiling_days integer,
  total_bytes bigint
)
language sql security invoker set search_path = ''
as $$ select * from private.analytics_health(); $$;

-- ── 5. Privileges ─────────────────────────────────────────────────────────────────────────
revoke all on function
  private.analytics_today(), private.analytics_purge(), private.analytics_daily_ceiling(),
  private.record_visit(text, text, text, text, uuid, uuid, text),
  private.analytics_check(date, date), private.analytics_days(date, date),
  private.analytics_works(date, date), private.analytics_work_days(uuid, date, date),
  private.analytics_pages(date, date), private.analytics_referrers(date, date),
  private.analytics_health(),
  public.record_visit(text, text, text, text, uuid, uuid, text),
  public.analytics_days(date, date), public.analytics_works(date, date),
  public.analytics_work_days(uuid, date, date), public.analytics_pages(date, date),
  public.analytics_referrers(date, date), public.analytics_health()
from public, anon, authenticated;

-- Recording: visitors and readers, through the wrapper.
grant execute on function private.record_visit(text, text, text, text, uuid, uuid, text),
  public.record_visit(text, text, text, text, uuid, uuid, text)
  to anon, authenticated, service_role;
-- Reading: signed-in callers reach the functions, which refuse anyone but the aal2 administrator.
grant execute on function
  private.analytics_days(date, date), private.analytics_works(date, date),
  private.analytics_work_days(uuid, date, date), private.analytics_pages(date, date),
  private.analytics_referrers(date, date), private.analytics_health(),
  public.analytics_days(date, date), public.analytics_works(date, date),
  public.analytics_work_days(uuid, date, date), public.analytics_pages(date, date),
  public.analytics_referrers(date, date), public.analytics_health()
  to authenticated, service_role;
-- Expiry: the Backup job (as postgres) and service_role; never visitors.
grant execute on function private.analytics_purge(), private.analytics_daily_ceiling(),
  private.analytics_check(date, date)
  to service_role;
-- The current Kathmandu date reveals nothing.
grant execute on function private.analytics_today() to anon, authenticated, service_role;
