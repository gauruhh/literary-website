-- Profiles, settings, administrator role, aal2 helper, access token hook. (ST-06)
begin;
select no_plan();

select tests.create_user('11111111-1111-1111-1111-111111111111', 'reader1@example.test', 'Placeholder Reader One');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'reader2@example.test');
select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin@example.test', 'Placeholder Admin');
select tests.make_admin('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
-- Security review 2026-12-02: sign-up metadata with direction-override and zero-width characters.
select tests.create_user('44444444-4444-4444-4444-444444444444', 'reader4@example.test',
  ' Place' || U&'\202E' || 'holder' || U&'\200B' || ' Four ');

-- Sign-up side effects
select results_eq(
  $$ select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111' $$,
  array['Placeholder Reader One'], 'sign-up creates a profile with the given display name');
select results_eq(
  $$ select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222' $$,
  array['Reader'], 'a missing display name falls back to a neutral default');
select results_eq(
  $$ select display_name from public.profiles where id = '44444444-4444-4444-4444-444444444444' $$,
  array['Placeholder Four'],
  'sign-up strips direction-override and zero-width characters and surrounding spaces');
select results_eq(
  $$ select preferred_locale from public.profile_settings where user_id = '11111111-1111-1111-1111-111111111111' $$,
  array['ne'], 'settings default to Nepali (ADR-017)');

-- Anonymous visitors
select tests.as_anon();
select is_empty($$ select id from public.profiles $$,
  'anon sees no profiles of readers without approved comments');
select throws_ok($$ select user_id from public.profile_settings $$, '42501', null,
  'anon cannot read settings');
select throws_ok($$ select user_id from public.user_roles $$, '42501', null,
  'anon cannot read roles');
select throws_ok($$ update public.profiles set display_name = 'x' $$, '42501', null,
  'anon cannot update profiles');

-- Reader one
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select results_eq(
  $$ update public.profiles set display_name = 'Placeholder Renamed'
     where id = '11111111-1111-1111-1111-111111111111' returning display_name $$,
  array['Placeholder Renamed'], 'a reader updates their own display name');
select results_eq($$ select count(*) from public.profiles $$, array[1::bigint],
  'a reader sees only their own profile (no one else has approved comments)');
select is_empty(
  $$ update public.profiles set display_name = 'Hijacked'
     where id = '22222222-2222-2222-2222-222222222222' returning id $$,
  'ST-06: a reader cannot update another profile');
select results_eq($$ select count(*) from public.profile_settings $$, array[1::bigint],
  'a reader sees only their own settings');
select is_empty(
  $$ update public.profile_settings set preferred_theme = 'dark'
     where user_id = '22222222-2222-2222-2222-222222222222' returning user_id $$,
  'a reader cannot change another reader''s settings');
select results_eq(
  $$ update public.profile_settings set preferred_theme = 'dark'
     where user_id = '11111111-1111-1111-1111-111111111111' returning preferred_theme $$,
  array['dark'], 'a reader changes their own settings');
select throws_ok(
  $$ update public.profiles set display_name = 'e' || U&'\0301'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'display names must be NFC');
select throws_ok(
  $$ update public.profiles set display_name = repeat('x', 61)
     where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'display names are at most 60 characters');
select throws_ok(
  $$ update public.profiles set avatar_path = '22222222-2222-2222-2222-222222222222/a.png'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'an avatar path must be inside the reader''s own folder');
select throws_ok(
  $$ update public.profiles set avatar_path = '11111111-1111-1111-1111-111111111111/other.png'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'an avatar path must be the reader''s single avatar object');
select results_eq(
  $$ update public.profiles set avatar_path = '11111111-1111-1111-1111-111111111111/avatar.webp'
     where id = '11111111-1111-1111-1111-111111111111' returning avatar_path $$,
  array['11111111-1111-1111-1111-111111111111/avatar.webp'],
  'a reader points their profile at their own avatar');
select throws_ok(
  $$ update public.profiles set display_name = 'Placeholder' || U&'\202E' || 'Admin'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'display names cannot contain bidi override characters');
select throws_ok(
  $$ update public.profiles set display_name = 'Placeholder' || U&'\200B' || 'Admin'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'display names cannot contain zero-width spaces');
select throws_ok(
  $$ update public.profiles set display_name = 'Placeholder' || chr(10) || 'Admin'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'display names cannot contain control characters');
select throws_ok(
  $$ update public.profiles set display_name = ' Placeholder'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'display names cannot start or end with spaces');
select results_eq(
  $$ update public.profiles set display_name = 'नमुना' || U&'\200D' || 'पाठक'
     where id = '11111111-1111-1111-1111-111111111111' returning display_name $$,
  array['नमुना' || U&'\200D' || 'पाठक'],
  'ZWJ stays allowed in display names (Nepali spelling needs it)');
select throws_ok(
  $$ update public.profiles set id = '33333333-3333-3333-3333-333333333333'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  '42501', null, 'a reader cannot change their profile id');
select is_empty($$ select user_id from public.user_roles $$, 'a reader sees no roles');
select throws_ok(
  $$ insert into public.user_roles (user_id, role) values ('11111111-1111-1111-1111-111111111111', 'admin') $$,
  '42501', null, 'a reader cannot make themselves administrator');
select ok(not private.is_admin_aal2(), 'a reader is not an administrator');

select tests.authenticate_as('11111111-1111-1111-1111-111111111111', 'aal2');
select ok(not private.is_admin_aal2(), 'MFA alone does not make a reader an administrator');

-- Administrator
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal1');
select ok(private.is_admin(), 'the admin is recognised');
select ok(not private.is_admin_aal2(), 'without MFA (aal1) the admin has no admin rights');
select is_empty($$ select user_id from public.user_roles $$, 'aal1 admin cannot read roles');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal2');
select ok(private.is_admin_aal2(), 'with MFA (aal2) the admin has admin rights');
select results_eq($$ select count(*) from public.user_roles $$, array[1::bigint],
  'aal2 admin reads roles');
select throws_ok(
  $$ insert into public.user_roles (user_id, role) values ('22222222-2222-2222-2222-222222222222', 'admin') $$,
  '42501', null, 'roles cannot be granted through the Data API, even by the admin');
select results_eq($$ select count(*) from public.profiles $$, array[4::bigint],
  'aal2 admin sees all profiles');

-- Access token hook (called by Supabase Auth)
select tests.as_owner();
select is(
  public.custom_access_token_hook(jsonb_build_object(
    'user_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'claims', '{"role":"authenticated"}'::jsonb))
    -> 'claims' ->> 'user_role',
  'admin', 'the hook adds user_role for the admin');
select ok(
  not (public.custom_access_token_hook(jsonb_build_object(
    'user_id', '11111111-1111-1111-1111-111111111111',
    'claims', '{"role":"authenticated","user_role":"admin"}'::jsonb)) -> 'claims' ? 'user_role'),
  'the hook strips a forged user_role claim for readers');

select * from finish();
rollback;
