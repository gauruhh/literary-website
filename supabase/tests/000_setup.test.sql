-- Test helpers, installed into the ephemeral CI database only (ADR-016).
-- This file COMMITS so later files can use the helpers. Never run `supabase test db`
-- against a hosted project.
--
-- All test data is clearly labelled placeholder text (CLAUDE.md rule 1).
begin;
create extension if not exists pgtap with schema extensions;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

-- Create an auth user; the on_auth_user_created trigger adds profile + settings.
-- Users have a confirmed email address unless p_confirmed is false (Phase 5: only
-- email-verified readers comment).
create or replace function tests.create_user(
  p_id uuid, p_email text, p_name text default null, p_confirmed boolean default true
)
returns uuid
language plpgsql
security definer
as $$
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at,
                          updated_at, email_confirmed_at)
  values (
    p_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
    -- As the site's registration page sends it: the age has been declared.
    jsonb_strip_nulls(jsonb_build_object('display_name', p_name, 'age_declared', 13)),
    now(), now(), case when p_confirmed then now() end
  );
  return p_id;
end;
$$;

create or replace function tests.make_admin(p_user uuid)
returns void
language sql
security definer
as $$ insert into public.user_roles (user_id, role) values (p_user, 'admin'); $$;

-- Switch to a signed-in user for the rest of the transaction. p_aal: 'aal1' or 'aal2'.
-- (No SET clause on these functions, so the role change outlives the call.)
-- p_password_age: seconds since a password sign-in (the `amr` claim), or null for none.
create or replace function tests.authenticate_as(
  p_user uuid, p_aal text default 'aal1', p_password_age integer default null
)
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', (jsonb_build_object(
    'sub', p_user, 'role', 'authenticated', 'aud', 'authenticated', 'aal', p_aal)
    || case when p_password_age is null then '{}'::jsonb
            else jsonb_build_object('amr', jsonb_build_array(jsonb_build_object(
              'method', 'password',
              'timestamp', extract(epoch from now())::bigint - p_password_age))) end)::text,
    true);
end;
$$;

create or replace function tests.as_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end;
$$;

-- Back to the test runner's own role (used for setup and for checking that denied writes
-- left rows intact).
create or replace function tests.as_owner()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'none', true);  -- = RESET ROLE (back to the session user)
  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- A placeholder ProseMirror document (never literary content).
create or replace function tests.doc(p_text text default 'Placeholder text.')
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
      jsonb_build_object('type', 'text', 'text', p_text)))));
$$;

-- Insert a work and its draft directly (as the owner). Published works get a snapshot.
create or replace function tests.create_work(
  p_id uuid,
  p_slug text,
  p_status public.work_status default 'published',
  p_published_at timestamptz default now(),
  p_deleted boolean default false,
  p_comments_enabled boolean default true
)
returns uuid
language plpgsql
security definer
as $$
begin
  insert into public.works (id, kind, status, slug, lang, title, published_doc, published_version,
                            published_at, scheduled_for, deleted_at, comments_enabled)
  values (
    p_id, 'poem', p_status, p_slug, 'en',
    case when p_status = 'published' then 'Placeholder ' || p_slug end,
    case when p_status = 'published' then tests.doc() end,
    case when p_status = 'published' then 1 end,
    case when p_status = 'published' then p_published_at end,
    case when p_status = 'scheduled' then now() + interval '1 day' end,
    case when p_deleted then now() end,
    p_comments_enabled
  );
  insert into public.work_drafts (work_id, title, doc)
  values (p_id, 'Placeholder draft ' || p_slug, tests.doc('Placeholder draft text.'));
  return p_id;
end;
$$;

grant execute on all functions in schema tests to anon, authenticated;

select plan(1);
select has_function('tests', 'authenticate_as', array['uuid', 'text', 'integer'], 'test helpers installed');
select * from finish();
commit;
