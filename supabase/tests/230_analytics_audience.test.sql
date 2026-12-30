-- Migration 20261228140000_analytics_audience: country and device totals, apart from everything else.
begin;
select no_plan();
select tests.create_user('aaaaaaaa-0000-0000-0000-000000002300', 'admin-230@example.test', 'Placeholder Admin');
select tests.make_admin('aaaaaaaa-0000-0000-0000-000000002300');
select tests.create_user('11111111-1111-1111-1111-111111112300', 'reader-230@example.test', 'Placeholder Reader');

create function pg_temp.visit(p_who integer, p_country text, p_device text, p_event text default 'view') returns void
language sql as $$ select public.record_visit(repeat(to_hex(p_who), 64), p_event, 'home', 'en', null, null, null, p_country, p_device); $$;
create function pg_temp.audience(p_days integer default 0) returns setof text language sql as $$
  select part || ' ' || name || ' ' || views || ' ' || visitor_days
  from public.analytics_audience(private.analytics_today() - p_days, private.analytics_today()) order by 1; $$;

select tests.as_anon();
select pg_temp.visit(1, 'AU', 'phone') from generate_series(1, 5);
select pg_temp.visit(2, 'AU', 'tablet');
select pg_temp.visit(3, 'NP', 'desktop');
select pg_temp.visit(4, null, null);
select pg_temp.visit(5, 'au', 'television');
select pg_temp.visit(5, 'Australia', 'phone; model');
select throws_ok($$ select * from public.analytics_audience(current_date, current_date) $$, '42501', null, 'visitors cannot read the totals');
select tests.authenticate_as('11111111-1111-1111-1111-111111112300');
select throws_ok($$ select * from public.analytics_audience(current_date, current_date) $$, '42501', null, 'nor can readers');
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000002300', 'aal1');
select throws_ok($$ select * from public.analytics_audience(current_date, current_date) $$, '42501', null, 'nor the administrator without the second factor');
select tests.as_owner();
grant usage on schema private to authenticated;
grant execute on function private.analytics_today() to authenticated;
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000002300', 'aal2');
select results_eq($$ select pg_temp.audience() $$,
  array['country AU 6 2', 'country other 4 3', 'device desktop 1 1', 'device phone 5 1', 'device tablet 1 1'],
  'visits per country and device; what is unknown or not one of the words is "other" or not counted; a country with one visit is not named');
select tests.as_owner();
select is((select views from private.analytics_countries_daily where country = 'NP'), 1, 'kept apart until the day is over');
update private.analytics_countries_daily set day = day - 1;
update private.analytics_devices_daily set day = day - 1;
select private.analytics_purge();
select private.analytics_purge();
select results_eq($$ select country || ' ' || views || ' ' || visitor_days from private.analytics_countries_daily order by 1 $$,
  array['AU 6 2', 'other 4 3'], 'then small countries are merged for good');
update private.analytics_countries_daily set day = (private.analytics_today() - interval '25 months')::date - 1;
update private.analytics_devices_daily set day = (private.analytics_today() - interval '25 months')::date - 1;
select private.analytics_purge();
select is((select count(*)::integer from private.analytics_countries_daily), 2, 'the daily cleaning leaves old totals alone (migration 32)');
select private.retention_step('analytics', true);
select results_eq($$ select (select count(*)::integer from private.analytics_countries_daily), (select count(*)::integer from private.analytics_devices_daily) $$,
  $$ values (0, 0) $$, 'after 25 months they are gone');
select tests.as_anon();
select lives_ok($$ select public.record_visit(repeat('a', 64), 'view', 'home', 'ne') $$, 'an older version of the site can still count');
select * from finish();
rollback;
