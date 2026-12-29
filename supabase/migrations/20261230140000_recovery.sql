-- Migration 29 · What was deleted stays deleted after a backup is restored, and whether the backups
-- and the regular job are up to date (owner, 2026-12-30, decisions 5 and 13). Prepared for the
-- owner's review; applied only by the owner, after migration 28.
--
--   1. private.deletion_records: for every deleted account, comment, reaction with a name and help
--      request one line: what kind, its random number, when. No name, address or text.
--   2. The backup leaves this table out. The list goes into a sealed file of its own every night
--      (scripts/backup/deletion-list.sh), so the newest list can be used with an older backup.
--   3. A restored database starts closed: nobody reaches it through the API. It opens only after the
--      list was applied and everything on it is gone (scripts/backup/reconcile-deletions.sh;
--      docs/runbooks/backup-restore.md, section 5 E). Doing it twice does no harm.
--   4. private.backup_log: when a backup was made, and which of the owner's own copies are still kept.
--      A line on the list is only dropped when no kept backup can hold the deleted thing any more.
--
-- The functions of part 3 can be run by the database's owner only, never through the API.
-- NOTHING HERE DELETES A BACKUP OR ANYTHING ELSE in ordinary use.
--
-- Forward-only. Recovery: drop the triggers and functions; the tables may stay.

-- ── 1. The list ───────────────────────────────────────────────────────────────────────────
create table private.deletion_records (
  kind text not null check (kind in ('account', 'comment', 'reaction', 'request')),
  id uuid not null,
  deleted_at timestamptz not null default now(),
  primary key (kind, id)
);
create index deletion_records_time_idx on private.deletion_records (deleted_at);
alter table private.deletion_records enable row level security;
revoke all on private.deletion_records from public, anon, authenticated;

create function private.record_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if tg_table_schema = 'auth' then
    v_id := old.id;
  -- With an account or a work goes everything of it; the account's own line, or the work's absence
  -- from the owner's list, says enough.
  elsif not exists (select 1 from public.profiles p where p.id = old.user_id)
    or not exists (select 1 from public.works w where w.id = old.work_id) then
    return null;
  elsif tg_argv[0] = 'reaction' then
    -- Given before names were shown: only counted, never listed.
    v_id := old.shown_as;
  else
    v_id := old.id;
  end if;
  if v_id is not null then
    insert into private.deletion_records (kind, id) values (tg_argv[0], v_id) on conflict do nothing;
  end if;
  return null;
end;
$$;
create trigger auth_users_record_deletion after delete on auth.users
  for each row execute function private.record_deletion('account');
create trigger comments_record_deletion after delete on public.comments
  for each row execute function private.record_deletion('comment');
create trigger reactions_record_deletion after delete on public.reactions
  for each row execute function private.record_deletion('reaction');

-- As in migration 25; a request deleted on somebody's wish must not come back either.
create or replace function private.support_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  delete from private.support_requests r where r.id = p_id;
  if not found then
    raise exception 'This request no longer exists.' using errcode = 'P0002';
  end if;
  insert into private.deletion_records (kind, id) values ('request', p_id) on conflict do nothing;
  perform private.audit('support.deleted', 'support_requests', p_id, '{}'::jsonb);
end;
$$;

-- ── 2. Backups and the regular job, as the Studio shows them ──────────────────────────────
create table private.backup_log (
  id uuid primary key default gen_random_uuid(),
  -- automatic: written by the nightly backup when it has succeeded · personal: the owner's own copy,
  -- entered in the Studio after it was opened and its checksums matched.
  kind text not null check (kind in ('automatic', 'personal')),
  made_at timestamptz not null check (made_at <= noted_at + interval '1 hour'),
  noted_at timestamptz not null default now(),
  -- A personal copy the owner has deleted.
  gone_at timestamptz,
  unique (kind, made_at)
);
alter table private.backup_log enable row level security;
revoke all on private.backup_log from public, anon, authenticated;
alter table private.site_settings
  add column jobs_ran_at timestamptz,
  -- A restored database: closed until the list is applied.
  add column closed_at timestamptz,
  add column reconciled_at timestamptz;

-- Run by the backup itself (it is signed in as the database's owner).
create function private.note_backup(p_made_at timestamptz)
returns void
language sql
set search_path = ''
as $$
  insert into private.backup_log (kind, made_at) values ('automatic', p_made_at) on conflict do nothing;
  -- The files themselves end after 30 days.
  delete from private.backup_log b where b.kind = 'automatic' and b.made_at < now() - interval '90 days';
$$;

create function private.newest_copy()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select b.id from private.backup_log b
  where b.kind = 'personal' and b.gone_at is null order by b.made_at desc limit 1;
$$;

create function private.backup_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return (
    select jsonb_build_object(
      'automatic', (select max(b.made_at) from private.backup_log b where b.kind = 'automatic'),
      'copies', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'made', b.made_at) order by b.made_at desc), '[]'::jsonb)
                 from private.backup_log b where b.kind = 'personal' and b.gone_at is null),
      'jobs', s.jobs_ran_at, 'deleting', s.retention_enabled)
    from private.site_settings s);
end;
$$;

create function private.note_copy(p_made_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  if p_made_at is null or p_made_at > now() then
    raise exception 'A backup cannot be from the future.' using errcode = '22023';
  end if;
  insert into private.backup_log (kind, made_at) values ('personal', p_made_at)
  on conflict (kind, made_at) do update set gone_at = null;
  perform private.audit('backup.copy_noted', 'backup_log', null, jsonb_build_object('made', p_made_at));
end;
$$;

-- Says that a copy has been deleted. It deletes nothing itself, and refuses the newest one: the last
-- working copy stays until a newer one has been checked.
create function private.copy_gone(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  if p_id = private.newest_copy() then
    raise exception 'The newest working copy has to stay.' using errcode = 'PT409';
  end if;
  update private.backup_log b set gone_at = now() where b.id = p_id and b.kind = 'personal' and b.gone_at is null;
  if not found then
    raise exception 'This copy is not on the list.' using errcode = 'P0002';
  end if;
  perform private.audit('backup.copy_gone', 'backup_log', p_id, '{}'::jsonb);
end;
$$;

-- Lines older than this are not needed any more: 90 days have passed and every copy still kept is
-- younger. Null while no copy has been entered: then nothing is known, and every line stays.
create function private.deletions_needed_from()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select least(now() - interval '90 days', min(b.made_at)) from private.backup_log b
  where b.kind = 'personal' and b.gone_at is null having count(*) > 0;
$$;

-- ── 3. After a restore (the database's owner only) ────────────────────────────────────────
create function private.deletion_list()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'format', 'gauruh-deletions', 'version', 1, 'made_at', now(),
    'records', (select coalesce(jsonb_agg(jsonb_build_array(d.kind, d.id, d.deleted_at) order by d.deleted_at, d.id), '[]'::jsonb)
                from private.deletion_records d),
    'barred', (select coalesce(jsonb_agg(jsonb_build_array(encode(b.mark, 'hex'), b.expires_at) order by b.expires_at, b.mark), '[]'::jsonb)
               from private.barred_emails b where b.expires_at > now()));
$$;

-- Nobody reaches the database through the API: every request of a visitor or a reader is refused,
-- and with it the emails and the regular job. Signing in changes nothing about that.
create function private.recovery_close()
returns void
language plpgsql
set search_path = ''
as $$
begin
  revoke usage on schema public from public, anon, authenticated;
  -- Closing it twice changes nothing: the restored data is what was there at the first time.
  update private.site_settings set closed_at = now(), reconciled_at = null, jobs_ran_at = null where closed_at is null;
end;
$$;

-- What of the list is still there.
create function private.recovery_left()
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
    where d.kind = 'reaction' and exists (select 1 from public.reactions r where r.shown_as = d.id)
  union all select 'request', count(*)::integer from private.deletion_records d
    where d.kind = 'request' and exists (select 1 from private.support_requests r where r.id = d.id);
$$;

-- Deletes again what the list names. The numbers in the answer are how many of each were back.
create function private.recovery_reapply(p_list jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_back jsonb;
  v_archive bigint;
  v_closed timestamptz := (select s.closed_at from private.site_settings s);
begin
  if v_closed is null then
    raise exception 'Close the restored database first: select private.recovery_close();' using errcode = '55000';
  end if;
  if p_list ->> 'format' is distinct from 'gauruh-deletions' or p_list ->> 'version' is distinct from '1'
    or jsonb_typeof(p_list -> 'records') is distinct from 'array'
    or jsonb_typeof(p_list -> 'barred') is distinct from 'array'
    or (p_list ->> 'made_at')::timestamptz is null then
    raise exception 'This is not a list of deletions.' using errcode = '22023';
  end if;
  -- An older list than the backup would leave out what was deleted in between.
  if (p_list ->> 'made_at')::timestamptz < greatest(
      (select max(u.created_at) from auth.users u where u.created_at <= v_closed),
      (select max(a.created_at) from public.audit_log a where a.created_at <= v_closed),
      (select max(c.created_at) from public.comments c where c.created_at <= v_closed)) then
    raise exception 'This list is older than the restored data. Use the newest one.' using errcode = '22023';
  end if;

  insert into private.deletion_records (kind, id, deleted_at)
  select r ->> 0, (r ->> 1)::uuid, (r ->> 2)::timestamptz from jsonb_array_elements(p_list -> 'records') r
  on conflict (kind, id) do nothing;
  select jsonb_object_agg(x.kind, x.left_over) into v_back from private.recovery_left() x;
  select coalesce(max(a.id), 0) into v_archive from private.moderation_archive a;

  -- Their help requests: closed on the day the account went, not today.
  update private.support_requests r
  set user_id = null, status = 'closed', resolved_at = coalesce(r.resolved_at, d.deleted_at),
      closed_at = coalesce(r.closed_at, d.deleted_at)
  from private.deletion_records d where d.kind = 'account' and d.id = r.user_id;
  delete from public.comments c using private.deletion_records d where d.kind = 'comment' and d.id = c.id;
  delete from public.reactions r using private.deletion_records d where d.kind = 'reaction' and d.id = r.shown_as;
  delete from private.support_requests r using private.deletion_records d where d.kind = 'request' and d.id = r.id;
  delete from auth.users u using private.deletion_records d where d.kind = 'account' and d.id = u.id;
  -- The case records of those accounts were made when they were really deleted; 90 days ran from then.
  delete from private.moderation_archive a where a.id > v_archive;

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

  if exists (select 1 from private.recovery_left() x where x.left_over > 0) then
    raise exception 'Something on the list is still there.' using errcode = '55000';
  end if;
  update private.site_settings set reconciled_at = now();
  return v_back;
end;
$$;

-- Refuses until the list has been applied since the database was closed and nothing of it is there.
create function private.recovery_open()
returns void
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from private.site_settings s
             where s.closed_at is not null and (s.reconciled_at is null or s.reconciled_at < s.closed_at))
    or exists (select 1 from private.recovery_left() x where x.left_over > 0) then
    raise exception 'The list of deletions has not been applied. The database stays closed.' using errcode = '55000';
  end if;
  grant usage on schema public to public, anon, authenticated;
  update private.site_settings set closed_at = null;
end;
$$;

revoke all on function private.record_deletion(), private.note_backup(timestamptz), private.newest_copy(),
  private.backup_state(), private.note_copy(timestamptz), private.copy_gone(uuid),
  private.deletions_needed_from(), private.deletion_list(), private.recovery_close(),
  private.recovery_left(), private.recovery_reapply(jsonb), private.recovery_open()
from public, anon, authenticated, service_role;
grant execute on function private.backup_state(), private.note_copy(timestamptz), private.copy_gone(uuid)
  to authenticated;

create function public.backup_state()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.backup_state(); $$;
create function public.note_copy(p_made_at timestamptz)
returns void language sql security invoker set search_path = ''
as $$ select private.note_copy(p_made_at); $$;
create function public.copy_gone(p_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.copy_gone(p_id); $$;
revoke all on function public.backup_state(), public.note_copy(timestamptz), public.copy_gone(uuid)
  from public, anon, authenticated;
grant execute on function public.backup_state(), public.note_copy(timestamptz), public.copy_gone(uuid)
  to authenticated;
