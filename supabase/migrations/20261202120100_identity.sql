-- Phase 2 · 2/7 · Identity: reader profiles, private settings, administrator role,
-- role helpers and the custom access token hook.

-- ── Display names: NFC, 1–60 characters, no surrounding spaces, and none of the invisible
-- or text-direction characters that make a name look like someone else's (control
-- characters, zero-width space, LRM/RLM, bidi embeddings/overrides/isolates, BOM).
-- ZWJ and ZWNJ (U+200D, U+200C) stay allowed: Nepali spelling needs them.
create function private.display_name_unsafe_chars()
returns text
language sql
immutable
set search_path = ''
as $$ select '[\x01-\x1f\x7f-\x9f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]'::text; $$;

create function private.is_display_name(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is nfc normalized
    and char_length(p) between 1 and 60
    and p = btrim(p)
    and p !~ private.display_name_unsafe_chars();
$$;
revoke all on function private.display_name_unsafe_chars(), private.is_display_name(text)
  from public, anon, authenticated;
grant execute on function private.display_name_unsafe_chars(), private.is_display_name(text)
  to authenticated, service_role;

-- ── Profiles: the public face of a reader (shown next to approved comments) ──────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (private.is_display_name(display_name)),
  -- One avatar object per reader: avatars/{user id}/avatar.{jpg|png|webp} (storage policy).
  avatar_path text
    check (avatar_path is null or avatar_path ~ ('^' || id::text || '/avatar\.(jpg|png|webp)$')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is
  'Public reader identity. Visible to others only once the reader has an approved comment.';

-- ── Settings: private to the reader ──────────────────────────────────────────────────────
create table public.profile_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  preferred_locale text not null default 'ne' check (preferred_locale in ('ne', 'en')),
  preferred_theme text not null default 'system'
    check (preferred_theme in ('system', 'light', 'dark')),
  updated_at timestamptz not null default now()
);

-- ── Roles: assigned only with SQL by the owner (see DATABASE.md §9) ──────────────────────
create table public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null,
  granted_at timestamptz not null default now()
);
comment on table public.user_roles is
  'Administrator assignment. Not writable through the Data API; changes are audited.';

create trigger profiles_updated_at before update on public.profiles
  for each row execute function extensions.moddatetime(updated_at);
create trigger profile_settings_updated_at before update on public.profile_settings
  for each row execute function extensions.moddatetime(updated_at);

-- ── Role helpers ────────────────────────────────────────────────────────────────────────
create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role = 'admin'
  );
$$;
comment on function private.is_admin() is
  'True when the caller is an administrator (any assurance level). Reads only; never use for writes.';

-- Every administrator policy uses this: the admin role AND a multi-factor session (aal2).
create function private.is_admin_aal2()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2' and private.is_admin();
$$;

revoke all on function private.is_admin(), private.is_admin_aal2() from public, anon, authenticated;
grant execute on function private.is_admin(), private.is_admin_aal2()
  to anon, authenticated, service_role;

-- ── New user → profile + settings ────────────────────────────────────────────────────────
create function private.handle_new_user()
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
begin
  if v_name = '' then
    v_name := 'Reader';
  end if;
  insert into public.profiles (id, display_name) values (new.id, v_name);
  insert into public.profile_settings (user_id) values (new.id);
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ── Custom access token hook: adds `user_role` for optimistic UI routing only ────────────
-- Authorisation never trusts this claim: RLS re-checks public.user_roles on every query.
create function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_claims jsonb := coalesce(event -> 'claims', '{}'::jsonb);
  v_role public.app_role;
begin
  select r.role into v_role from public.user_roles r where r.user_id = (event ->> 'user_id')::uuid;
  if v_role is null then
    v_claims := v_claims - 'user_role';
  else
    v_claims := jsonb_set(v_claims, '{user_role}', to_jsonb(v_role));
  end if;
  return jsonb_set(event, '{claims}', v_claims);
end;
$$;
revoke all on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;

-- ── Privileges and row-level security ────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.profile_settings enable row level security;
alter table public.user_roles enable row level security;

revoke all on public.profiles, public.profile_settings, public.user_roles from anon, authenticated;

grant select (id, display_name, avatar_path) on public.profiles to anon;
grant select (id, display_name, avatar_path, created_at) on public.profiles to authenticated;
grant update (display_name, avatar_path) on public.profiles to authenticated;

grant select on public.profile_settings to authenticated;
grant update (preferred_locale, preferred_theme) on public.profile_settings to authenticated;

grant select on public.user_roles to authenticated;

-- The public-commenter read policy on profiles is created with the comments table
-- (20261202120300_community.sql), because it refers to it.
create policy "profiles: update own, or admin"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin_aal2()))
  with check (id = (select auth.uid()) or (select private.is_admin_aal2()));

create policy "profile_settings: read own"
  on public.profile_settings for select to authenticated
  using (user_id = (select auth.uid()));
create policy "profile_settings: update own"
  on public.profile_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "user_roles: admin reads"
  on public.user_roles for select to authenticated
  using ((select private.is_admin_aal2()));
