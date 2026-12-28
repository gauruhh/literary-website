-- Migration 23 · Where visits come from and on what kind of device (owner, 2026-12-28; design
-- docs/plans/four-batches-design.md). Prepared for the owner's review; applied only by the owner,
-- after migration 22.
--
-- Two daily totals beside those of migration 15: visits per country, and per phone, tablet or
-- computer. The country is the two letters the hosting platform puts into a request header; the
-- site looks nothing up and sends no address here. The device is one of three words the site's
-- server chooses; the browser's own description is not sent either. The two are never combined
-- with each other, with a work, or with a visitor, and a country with fewer than five views is
-- merged into "other" once its day is over, so a small total does not point to one person.
--
-- As before, nothing is recorded without the visitor's yes (checked by the page and by /v).
--
-- Forward-only. Recovery: recreate the two functions from migration 15 and drop the two tables.

create table private.analytics_countries_daily (
  day date not null,
  country text not null check (country ~ '^([A-Z]{2}|other)$'),
  views integer not null default 0 check (views >= 0),
  visitor_days integer not null default 0 check (visitor_days >= 0),
  primary key (day, country)
);
create table private.analytics_devices_daily (
  day date not null,
  device text not null check (device in ('phone', 'tablet', 'desktop')),
  views integer not null default 0 check (views >= 0),
  visitor_days integer not null default 0 check (visitor_days >= 0),
  primary key (day, device)
);
alter table private.analytics_countries_daily enable row level security;
alter table private.analytics_devices_daily enable row level security;
revoke all on private.analytics_countries_daily, private.analytics_devices_daily
  from public, anon, authenticated;

-- As in migration 15, with the two new tables.
create or replace function private.analytics_purge()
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
  delete from private.analytics_countries_daily where day < v_oldest;
  delete from private.analytics_devices_daily where day < v_oldest;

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

-- As in migration 15, with the two new totals. The old functions go, so that a call without the new
-- values (an older version of the site) still finds exactly one.
drop function public.record_visit(text, text, text, text, uuid, uuid, text);
drop function private.record_visit(text, text, text, text, uuid, uuid, text);

create function private.record_visit(
  p_prehash text,
  p_event text,
  p_page_kind text,
  p_locale text,
  p_work_id uuid,
  p_collection_id uuid,
  p_referrer_host text,
  p_country text,
  p_device text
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
  v_first_today boolean;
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
  v_first_today := v_events = 1;
  if v_first_today then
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

  -- The country the hosting platform names, and the kind of device: two separate totals, never
  -- combined with each other, with a work or with a visitor.
  if p_event = 'view' or v_first_today then
    insert into private.analytics_countries_daily as c (day, country, views, visitor_days)
    values (v_day, case when p_country ~ '^[A-Z]{2}$' then p_country else 'other' end,
            (p_event = 'view')::integer, v_first_today::integer)
    on conflict (day, country) do update
      set views = c.views + excluded.views, visitor_days = c.visitor_days + excluded.visitor_days;
    if p_device in ('phone', 'tablet', 'desktop') then
      insert into private.analytics_devices_daily as d (day, device, views, visitor_days)
      values (v_day, p_device, (p_event = 'view')::integer, v_first_today::integer)
      on conflict (day, device) do update
        set views = d.views + excluded.views, visitor_days = d.visitor_days + excluded.visitor_days;
    end if;
  end if;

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
  p_referrer_host text default null,
  p_country text default null,
  p_device text default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.record_visit(p_prehash, p_event, p_page_kind, p_locale, p_work_id,
                              p_collection_id, p_referrer_host, p_country, p_device);
$$;

-- For the administrator: the two totals over a period.
create function private.analytics_audience(p_from date, p_to date)
returns table (part text, name text, views bigint, visitor_days bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.analytics_check(p_from, p_to);
  return query
    -- Today's small numbers are not merged yet, so they are here.
    select 'country', q.shown, sum(q.v)::bigint, sum(q.d)::bigint
    from (
      select case when c.day >= private.analytics_today() and c.views < 5 then 'other' else c.country end
               as shown, c.views as v, c.visitor_days as d
      from private.analytics_countries_daily c where c.day between p_from and p_to
    ) q group by q.shown
    union all
    select 'device', d.device, sum(d.views)::bigint, sum(d.visitor_days)::bigint
    from private.analytics_devices_daily d where d.day between p_from and p_to group by d.device;
end;
$$;
create function public.analytics_audience(p_from date, p_to date)
returns table (part text, name text, views bigint, visitor_days bigint)
language sql stable security invoker set search_path = ''
as $$ select * from private.analytics_audience(p_from, p_to); $$;

revoke all on function
  private.record_visit(text, text, text, text, uuid, uuid, text, text, text),
  public.record_visit(text, text, text, text, uuid, uuid, text, text, text),
  private.analytics_audience(date, date), public.analytics_audience(date, date)
from public, anon, authenticated;
grant execute on function
  private.record_visit(text, text, text, text, uuid, uuid, text, text, text),
  public.record_visit(text, text, text, text, uuid, uuid, text, text, text)
to anon, authenticated, service_role;
grant execute on function private.analytics_audience(date, date),
  public.analytics_audience(date, date) to authenticated, service_role;
