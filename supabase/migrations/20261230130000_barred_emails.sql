-- Migration 28 · No new account with the address of a permanently suspended one (owner, 2026-12-30,
-- decisions 14 and 19). Prepared for the owner's review; applied only by the owner, after
-- migration 27.
--
--   While such an account exists, its address is taken anyway. This is for the time after it was
--   deleted: for 12 months the database keeps a protected mark of the address, not the address.
--
--   * The mark is HMAC-SHA-256 of the address with a secret key. The key lies in Supabase Vault
--     (encrypted, its own key outside the database) and is never part of a backup, so nobody can try
--     addresses against a stolen copy. It is still personal data: only the functions below read it.
--   * OFF UNTIL THE OWNER SETS THE KEY, after the professional privacy review. Without the key
--     nothing is kept and nobody is refused:
--       select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'email_mark_key');
--     Keep the same value somewhere safe: after a restore the marks need it again.
--   * Nobody can find out through registering whether an address is marked. The site gives the same
--     answer as always and writes to the address itself. Whoever goes around the site gets an account
--     that is suspended from the start, which only the owner of the mailbox can open.
--   * No device, network or name is looked at or kept.
--
-- Forward-only. Recovery: drop the triggers and functions, recreate private.restriction from
-- migration 24, drop the two tables, delete the secret.

create table private.barred_emails (
  mark bytea primary key check (octet_length(mark) = 32),
  expires_at timestamptz not null,
  -- The owner of the mailbox is told at most once a day.
  told_at timestamptz
);
-- An account made around the site's own registration with such an address.
create table private.barred_accounts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  mark bytea not null references private.barred_emails (mark) on delete cascade
);
create index barred_accounts_mark_idx on private.barred_accounts (mark);
alter table private.barred_emails enable row level security;
alter table private.barred_accounts enable row level security;
revoke all on private.barred_emails, private.barred_accounts from public, anon, authenticated;

-- Null without the key (or without Vault).
create function private.email_mark(p_email text)
returns bytea
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_key text;
begin
  if to_regclass('vault.decrypted_secrets') is null or nullif(btrim(p_email), '') is null then
    return null;
  end if;
  execute 'select s.decrypted_secret from vault.decrypted_secrets s where s.name = ''email_mark_key'' limit 1'
  into v_key;
  if v_key is null or v_key !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  return extensions.hmac(convert_to(lower(btrim(p_email)), 'UTF8'), decode(v_key, 'hex'), 'sha256');
end;
$$;

create function private.is_barred(p_mark bytea)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.barred_emails b where b.mark = p_mark and b.expires_at > now());
$$;

-- As in migration 24, with an account that began under such an address.
create or replace function private.restriction(p_user_id uuid)
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select case when exists (
      select 1 from private.barred_accounts a join private.barred_emails b on b.mark = a.mark
      where a.user_id = p_user_id and b.expires_at > now()) then 5::smallint
    else (
      select max(d.level) from public.account_decisions d
      where d.user_id = p_user_id and d.level >= 2 and d.over_at is null
        and (d.ends_at is null or d.ends_at > now())) end;
$$;

-- The account goes: the mark is made while the decision can still be read. A second account under the
-- same mark does not make the 12 months longer.
create function private.keep_barred_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.restriction(old.id) = 5 then
    insert into private.barred_emails (mark, expires_at)
    select m, now() + interval '12 months' from private.email_mark(old.email) m where m is not null
    on conflict (mark) do update set expires_at = excluded.expires_at
      where private.barred_emails.expires_at <= now();
  end if;
  return old;
end;
$$;
create trigger auth_users_keep_barred before delete on auth.users
  for each row execute function private.keep_barred_email();

-- Runs after on_auth_user_created (order of the names), which makes the profile.
create function private.note_barred_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mark bytea := private.email_mark(new.email);
begin
  if private.is_barred(v_mark) then
    insert into private.barred_accounts (user_id, mark) values (new.id, v_mark) on conflict do nothing;
  end if;
  return null;
end;
$$;
create trigger on_auth_user_created_barred after insert on auth.users
  for each row execute function private.note_barred_account();

-- The other way around it: moving a suspended account to a new address to free the old one, or an
-- account to a marked address. Both are done by somebody who is signed in and owns the mailbox.
create function private.refuse_barred_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email
    and (private.restriction(old.id) = 5 or private.is_barred(private.email_mark(new.email))) then
    raise exception 'This address cannot be used.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger auth_users_refuse_barred before update of email on auth.users
  for each row execute function private.refuse_barred_change();

-- For the registration form, asked by the site's server only. True: do not register, answer as
-- always. The owner of the mailbox gets an email about it, at most one a day.
create function private.refuse_registration(p_email text, p_locale text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mark bytea;
begin
  perform private.require_server();
  v_mark := private.email_mark(p_email);
  if v_mark is null or not private.is_barred(v_mark) then
    return false;
  end if;
  update private.barred_emails b set told_at = now()
  where b.mark = v_mark and (b.told_at is null or b.told_at < now() - interval '1 day');
  if found then
    insert into private.outbox (kind, address, locale)
    values ('registration_refused', lower(btrim(p_email)), case when p_locale = 'en' then 'en' else 'ne' end);
  end if;
  return true;
end;
$$;

-- ── The administrator ─────────────────────────────────────────────────────────────────────
-- The suspension was wrong, or enough time has passed: this address may register again, and an account
-- that began under it is free. Whether there was a mark is told to the administrator only.
create function private.allow_email(p_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_found boolean;
begin
  perform private.require_admin_aal2();
  delete from private.barred_emails b where b.mark = private.email_mark(p_email) and b.expires_at > now();
  v_found := found;
  perform private.audit('account.email_allowed', 'barred_emails', null, jsonb_build_object('found', v_found));
  return v_found;
end;
$$;

-- How many there are, and whether the key is set.
create function private.barred_state()
returns table (ready boolean, active integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return query select private.email_mark('state@example.org') is not null,
    (select count(*)::integer from private.barred_emails b where b.expires_at > now());
end;
$$;

-- A decision that is taken back while the account exists: whatever mark there is goes as well.
create function private.decision_lifted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.level = 5 and old.over_at is null and (new.over_at is not null or new.level < 5)
    and new.over_how is distinct from 'replaced' then
    delete from private.barred_emails b using auth.users u
    where u.id = new.user_id and b.mark = private.email_mark(u.email);
  end if;
  return null;
end;
$$;
create trigger account_decisions_lifted after update on public.account_decisions
  for each row execute function private.decision_lifted();

revoke all on function private.email_mark(text), private.is_barred(bytea), private.keep_barred_email(),
  private.note_barred_account(), private.refuse_barred_change(), private.refuse_registration(text, text),
  private.allow_email(text), private.barred_state(), private.decision_lifted()
from public, anon, authenticated;
grant execute on function private.refuse_registration(text, text) to anon;
grant execute on function private.allow_email(text), private.barred_state() to authenticated;

create function public.refuse_registration(p_email text, p_locale text)
returns boolean language sql security invoker set search_path = ''
as $$ select private.refuse_registration(p_email, p_locale); $$;
create function public.allow_email(p_email text)
returns boolean language sql security invoker set search_path = ''
as $$ select private.allow_email(p_email); $$;
create function public.barred_state()
returns table (ready boolean, active integer) language sql stable security invoker set search_path = ''
as $$ select * from private.barred_state(); $$;
revoke all on function public.refuse_registration(text, text), public.allow_email(text), public.barred_state()
  from public, anon, authenticated;
grant execute on function public.refuse_registration(text, text) to anon;
grant execute on function public.allow_email(text), public.barred_state() to authenticated;
