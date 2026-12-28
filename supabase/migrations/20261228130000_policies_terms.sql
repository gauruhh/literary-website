-- Migration 22 · Published policies, and which Terms a reader has accepted (owner, 2026-12-28;
-- design docs/plans/four-batches-design.md, section 4). Prepared for the owner's review; applied
-- only by the owner, after migration 21.
--
--   * public.policy_versions keeps every published version of the Privacy Policy and the Terms in
--     both languages, exactly as published: nobody can change one, the administrator included.
--   * A significant change is announced at least 14 days ahead, or with a written urgent reason; it
--     gives every reader a notice and an email. A small correction does neither.
--   * From the day a significant version of the Terms applies, a signed-in reader must accept it
--     before taking part: comments, reactions, unlocking and reading protected works. Checked here,
--     so a session that was already open, a second tab or a direct request meets the same rule.
--     Public works, policies, help, a copy of the data, deletion and signing out stay open.
--   * A record of acceptance is the account, the version and the time. No address and no device.
--
-- NOTHING CHANGES WHEN THIS IS APPLIED: while no version is published, nothing has to be accepted.
--
-- Forward-only. Recovery: drop the triggers *_0_allowed and restore private.can_read_work and
-- private.reader_can_read from migrations 14 and 21.

-- ── 1. Published versions ─────────────────────────────────────────────────────────────────
create table public.policy_versions (
  policy text not null check (policy in ('privacy', 'terms')),
  version text not null check (version ~ '^[1-9][0-9]{0,2}\.[0-9]{1,3}$'),
  change text not null check (change in ('first', 'significant', 'minor')),
  -- Why the 14 days could not be kept (security or law); shown on the page.
  urgent_reason text check (char_length(btrim(urgent_reason)) between 10 and 500),
  summary_en text not null check (char_length(btrim(summary_en)) between 3 and 2000),
  summary_ne text not null check (char_length(btrim(summary_ne)) between 3 and 2000),
  text_en text not null check (char_length(text_en) between 100 and 100000),
  text_ne text not null check (char_length(text_ne) between 100 and 100000),
  published_at timestamptz not null default now(),
  effective_at timestamptz not null,
  primary key (policy, version),
  constraint policy_versions_order unique (policy, effective_at),
  constraint policy_versions_notice check (
    change <> 'significant' or urgent_reason is not null
    or effective_at >= published_at + interval '14 days')
);
alter table public.policy_versions enable row level security;
revoke all on public.policy_versions from anon, authenticated;
grant select on public.policy_versions to anon, authenticated;
create policy "policy_versions: everyone" on public.policy_versions for select to anon, authenticated
  using (true);

-- A published version stays as it was. One that does not apply yet can be withdrawn as a whole.
create function private.policy_versions_keep()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and old.effective_at > now() then
    return old;
  end if;
  raise exception 'A published policy version cannot be changed.' using errcode = '42501';
end;
$$;
create trigger policy_versions_keep before update or delete on public.policy_versions
  for each row execute function private.policy_versions_keep();

-- ── 2. Acceptance ─────────────────────────────────────────────────────────────────────────
create table public.terms_acceptances (
  user_id uuid not null references public.profiles (id) on delete cascade,
  version text not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);
alter table public.terms_acceptances enable row level security;
revoke all on public.terms_acceptances from anon, authenticated;
grant select on public.terms_acceptances to authenticated;
create policy "terms_acceptances: own" on public.terms_acceptances for select to authenticated
  using (user_id = (select auth.uid()));

-- The version of the Terms in force; null before the first one applies.
create function private.current_terms()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select v.version from public.policy_versions v
  where v.policy = 'terms' and v.effective_at <= now()
  order by v.effective_at desc limit 1;
$$;

-- What a reader still has to accept: the version in force, if none has been accepted since the
-- last significant one took effect; otherwise null. Nothing for the administrator.
create function private.terms_due(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private.current_terms()
  where exists (
      select 1 from public.policy_versions n
      where n.policy = 'terms' and n.change <> 'minor' and n.effective_at <= now())
    and not exists (
      select 1 from public.terms_acceptances a
      join public.policy_versions v on v.policy = 'terms' and v.version = a.version
      where a.user_id = p_user_id and v.effective_at >= (
        select max(n.effective_at) from public.policy_versions n
        where n.policy = 'terms' and n.change <> 'minor' and n.effective_at <= now()))
    and not exists (
      select 1 from public.user_roles r where r.user_id = p_user_id and r.role = 'admin');
$$;

create function private.accept_terms(p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  -- Only what applies now, so nobody accepts a text they were not shown.
  if p_version is distinct from private.current_terms() then
    raise exception 'Another version applies now.' using errcode = 'PT409';
  end if;
  insert into public.terms_acceptances (user_id, version) values (auth.uid(), p_version)
  on conflict do nothing;
end;
$$;

-- Whoever registers agrees to the version in force (the registration page says so).
create function private.profiles_accept_terms()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.terms_acceptances (user_id, version)
  select new.id, private.current_terms() where private.current_terms() is not null;
  return null;
end;
$$;
create trigger profiles_accept_terms after insert on public.profiles
  for each row execute function private.profiles_accept_terms();

-- ── 3. The rule ───────────────────────────────────────────────────────────────────────────
-- Whether an account may use what is for readers. Migration 24 adds suspensions here.
create function private.reader_may_take_part(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.terms_due(p_user_id) is null; $$;

-- The same as a refusal with its reason, for writing: 428 when the Terms are waiting.
create function private.require_part(p_what text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.terms_due(auth.uid()) is not null then
    raise exception 'The updated Terms of Use are waiting to be accepted.' using errcode = 'PT428';
  end if;
end;
$$;

-- Before every other check of a comment or a reaction (triggers run in the order of their names).
create function private.part_allowed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and not private.is_admin_aal2() then
    perform private.require_part(tg_argv[0]);
  end if;
  return new;
end;
$$;
create trigger comments_0_allowed before insert or update of body on public.comments
  for each row execute function private.part_allowed('comment');
create trigger reactions_0_allowed before insert on public.reactions
  for each row execute function private.part_allowed('reaction');

create or replace function public.redeem_work_key(p_work_id uuid, p_key text)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.require_part('protected');
  select private.redeem_work_key(p_work_id, p_key);
$$;

-- As in migration 14; a key's permission now also needs the reader to be taking part.
create or replace function private.can_read_work(p_work_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
      select 1 from public.works w
      where w.id = p_work_id
        and w.status = 'published'
        and w.deleted_at is null
        and w.published_at <= now()
        and (
          w.access_level = 'public'
          or exists (
            select 1
            from private.work_access_grants g
            join private.work_access_keys k on k.work_id = g.work_id
            where g.work_id = w.id
              and g.user_id = auth.uid()
              and g.key_version = k.key_version
              and k.key_hash is not null
          ) and private.is_email_confirmed() and private.reader_may_take_part(auth.uid())
        )
    )
    or coalesce(private.is_admin_aal2(), false);
$$;

create or replace function private.reader_can_read(p_user_id uuid, p_work_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.works w
    where w.id = p_work_id and w.status = 'published' and w.deleted_at is null
      and w.published_at <= now()
      and (
        w.access_level = 'public'
        or exists (select 1 from public.user_roles r where r.user_id = p_user_id and r.role = 'admin')
        or exists (
          select 1 from private.work_access_grants g
          join private.work_access_keys k on k.work_id = g.work_id
          join auth.users u on u.id = g.user_id
          where g.work_id = w.id and g.user_id = p_user_id and g.key_version = k.key_version
            and k.key_hash is not null and u.email_confirmed_at is not null)
          and private.reader_may_take_part(p_user_id)
      )
  );
$$;

-- What every page needs to know about the signed-in reader: how many notices are unread, and which
-- version of the Terms is waiting.
create function private.reader_state()
returns table (unread integer, terms text)
language sql
stable
security definer
set search_path = ''
as $$
  select private.unread_notifications(), private.terms_due(auth.uid()) where auth.uid() is not null;
$$;

-- ── 4. Publishing (administrator with the second factor; audited) ─────────────────────────
create function private.publish_policy(
  p_policy text, p_version text, p_change text, p_effective_at timestamptz,
  p_summary_en text, p_summary_ne text, p_text_en text, p_text_ne text, p_urgent_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last public.policy_versions;
  v_effective timestamptz := greatest(coalesce(p_effective_at, now()), now());
begin
  perform private.require_admin_aal2();
  perform pg_advisory_xact_lock(hashtextextended('policy:' || p_policy, 0));
  select * into v_last from public.policy_versions v
  where v.policy = p_policy order by v.effective_at desc limit 1;
  if (v_last.version is null) <> (p_change = 'first') then
    raise exception 'The first version is published as the first, a later one as a change.'
      using errcode = '22023';
  end if;
  if p_change = 'minor' then
    v_effective := now();
  end if;
  if v_last.version is not null then
    if v_last.effective_at >= v_effective then
      raise exception 'A version that applies later is already published.' using errcode = '22023';
    end if;
    if string_to_array(p_version, '.')::integer[] <= string_to_array(v_last.version, '.')::integer[] then
      raise exception 'The version number must go up.' using errcode = '22023';
    end if;
  end if;
  insert into public.policy_versions (policy, version, change, urgent_reason, summary_en, summary_ne,
                                      text_en, text_ne, effective_at)
  values (p_policy, p_version, p_change, case when p_change = 'significant' then p_urgent_reason end,
          p_summary_en, p_summary_ne, p_text_en, p_text_ne, v_effective);
  if p_change = 'significant' then
    insert into public.notifications (user_id, kind, detail)
    select p.id, 'policy', jsonb_build_object('policy', p_policy, 'version', p_version, 'effective', v_effective)
    from public.profiles p
    where not exists (select 1 from public.user_roles r where r.user_id = p.id);
    insert into private.outbox (kind, user_id, detail)
    select 'policy', p.id, jsonb_build_object(
      'policy', p_policy, 'version', p_version, 'effective', v_effective,
      'summary_en', p_summary_en, 'summary_ne', p_summary_ne)
    from public.profiles p
    where not exists (select 1 from public.user_roles r where r.user_id = p.id);
  end if;
  perform private.audit('policy.published', 'policy_versions', null,
    jsonb_build_object('policy', p_policy, 'version', p_version, 'change', p_change,
                       'effective_at', v_effective));
end;
$$;

-- Takes back a version that does not apply yet, with its notices and the emails still waiting.
create function private.withdraw_policy(p_policy text, p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  delete from public.policy_versions v
  where v.policy = p_policy and v.version = p_version and v.effective_at > now();
  if not found then
    raise exception 'Only a version that does not apply yet can be withdrawn.' using errcode = '22023';
  end if;
  delete from public.notifications n
  where n.kind = 'policy' and n.detail @> jsonb_build_object('policy', p_policy, 'version', p_version);
  delete from private.outbox o
  where o.kind = 'policy' and o.done_at is null
    and o.detail @> jsonb_build_object('policy', p_policy, 'version', p_version);
  perform private.audit('policy.withdrawn', 'policy_versions', null,
    jsonb_build_object('policy', p_policy, 'version', p_version));
end;
$$;

-- ── 5. Privileges and wrappers ────────────────────────────────────────────────────────────
revoke all on function
  private.policy_versions_keep(), private.current_terms(), private.terms_due(uuid),
  private.accept_terms(text), private.profiles_accept_terms(), private.reader_may_take_part(uuid),
  private.require_part(text), private.part_allowed(), private.reader_state(),
  private.publish_policy(text, text, text, timestamptz, text, text, text, text, text),
  private.withdraw_policy(text, text)
from public, anon, authenticated;
grant execute on function private.accept_terms(text), private.require_part(text),
  private.part_allowed(), private.reader_state(),
  private.publish_policy(text, text, text, timestamptz, text, text, text, text, text),
  private.withdraw_policy(text, text)
to authenticated;

create function public.accept_terms(p_version text)
returns void language sql security invoker set search_path = ''
as $$ select private.accept_terms(p_version); $$;
create function public.reader_state()
returns table (unread integer, terms text) language sql stable security invoker set search_path = ''
as $$ select * from private.reader_state(); $$;
create function public.publish_policy(
  p_policy text, p_version text, p_change text, p_effective_at timestamptz,
  p_summary_en text, p_summary_ne text, p_text_en text, p_text_ne text,
  p_urgent_reason text default null
)
returns void language sql security invoker set search_path = ''
as $$
  select private.publish_policy(p_policy, p_version, p_change, p_effective_at, p_summary_en,
                                p_summary_ne, p_text_en, p_text_ne, p_urgent_reason);
$$;
create function public.withdraw_policy(p_policy text, p_version text)
returns void language sql security invoker set search_path = ''
as $$ select private.withdraw_policy(p_policy, p_version); $$;
revoke all on function public.accept_terms(text), public.reader_state(),
  public.publish_policy(text, text, text, timestamptz, text, text, text, text, text),
  public.withdraw_policy(text, text) from public, anon, authenticated;
grant execute on function public.accept_terms(text), public.reader_state(),
  public.publish_policy(text, text, text, timestamptz, text, text, text, text, text),
  public.withdraw_policy(text, text) to authenticated;
