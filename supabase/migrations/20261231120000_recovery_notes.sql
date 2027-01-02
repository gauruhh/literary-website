-- Migration 33 · RECOVER-03: a deletion is known outside before the reader is told (owner, 2026-12-31;
-- docs/plans/recovery-gap-solution.md). Prepared for the owner's review; applied only by the owner, in one go
-- with migrations 29 to 32.
--
--   1. After a reader has deleted something, the site's server asks for a small note about it (kind, number,
--      time), stores it sealed outside this database, and says here that it has arrived. The list of
--      everything still goes out every minute.
--   2. A note holds every deletion that is not known to have arrived, in a note or in a list, so a later one
--      makes up for one that failed. Each deletion has a number, without gaps: when the notes are read after a
--      loss, one that is missing between two others shows.
--   3. A list says up to which number it knows the deletions (numbered). What is higher has to be in a note.
--   4. A restored copy has notes of its own: its numbers begin anew when it opens.
--   5. The Studio learns since when a deletion has not arrived, and when the list was last known to be right.
--
-- A deletion is never refused or delayed by any of this: it is done before the note is asked for.
-- EXISTING ROWS: nothing is changed or deleted. Forward-only. Recovery: recreate next_list and recovery_copied
-- from migration 32 and backup_state from migration 31, and drop what is new here.

alter table private.deletion_records
  add column number bigint,
  -- The first list that knows it. Once that list or a later one has arrived, it needs no note.
  add column first_list bigint,
  -- When a note with it was known to have arrived.
  add column noted_at timestamptz;
create unique index deletion_records_number_idx on private.deletion_records (number);
alter table private.site_settings
  add column numbered bigint not null default 0,
  -- The last time the newest copy outside was known to say what this database says.
  add column copy_checked_at timestamptz;

-- Gives a number to every deletion that has none and answers with the last one. Whoever calls it holds the row
-- of the settings, so two cannot give the same.
create function private.number_deletions()
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_last bigint;
begin
  select s.numbered into v_last from private.site_settings s for update;
  with fresh as materialized (
    select d.kind, d.id, d.deleted_at from private.deletion_records d where d.number is null for update
  ), counted as (
    select f.kind, f.id, v_last + row_number() over (order by f.deleted_at, f.kind, f.id) as n from fresh f
  ), given as (
    update private.deletion_records d set number = c.n from counted c where d.kind = c.kind and d.id = c.id returning d.number
  )
  select greatest(v_last, max(g.number)) into v_last from given g;
  update private.site_settings set numbered = v_last where numbered <> v_last;
  return v_last;
end;
$$;

-- Not known to have arrived outside, neither in a note nor in a list.
create function private.open_deletions()
returns setof private.deletion_records
language sql
stable
set search_path = ''
as $$
  select d.* from private.deletion_records d
  where d.noted_at is null
    and (d.first_list is null or d.first_list > (select coalesce(s.copy_seq, 0) from private.site_settings s));
$$;

-- For the site's server only: a note about every deletion that is still open, or null when there is none. At
-- most 200, the oldest first; "more" says that this note does not hold all of them.
create function private.recovery_note()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s private.site_settings;
  v_note jsonb;
begin
  perform private.require_server();
  select * into s from private.site_settings for update;
  if s.closed_at is not null then
    raise exception 'This database is closed.' using errcode = '55000';
  end if;
  perform private.number_deletions();
  -- 'began' and 'lists' as on a list: where each database began, and the last number this one has given to a
  -- list. A note may be all that is left of a database, and then they say whether it followed another one or both
  -- went on (scripts/backup/open-list-copy.mjs).
  -- "more" comes from the very same look at the table: when a receipt arrived between two looks, a note without
  -- the newest deletion said that it was complete (fifth independent review, 1 January 2027).
  select jsonb_build_object('note', jsonb_build_object('format', 'gauruh-note', 'version', 1, 'histories', to_jsonb(s.histories),
      'began', to_jsonb(s.began), 'lists', s.list_seq, 'made_at', clock_timestamp(), 'seq', max(o.number) filter (where o.place <= 200),
      'records', jsonb_agg(jsonb_build_array(o.number, o.kind, o.id, o.deleted_at) order by o.number) filter (where o.place <= 200)),
      'more', count(*) > 200)
    into v_note
  -- One that was finished after the line above has no number yet: whoever deleted it asks for a note, too.
  from (select d.*, row_number() over (order by d.number) as place
        from private.open_deletions() d where d.number is not null order by d.number limit 201) o
  having count(*) > 0;
  return v_note;
end;
$$;
create function public.recovery_note()
returns jsonb language sql volatile security invoker set search_path = ''
as $$ select private.recovery_note(); $$;

-- Their note has arrived: the place outside has named the very file. p_database: which database wrote it. A receipt
-- that comes late, when a restored copy stands at the same address, says nothing about that one's numbers.
create function private.recovery_noted(p_database uuid, p_numbers bigint[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_server();
  if p_database is null or p_numbers is null or cardinality(p_numbers) not between 1 and 200 or array_position(p_numbers, null) is not null then
    raise exception 'Not the numbers of a note.' using errcode = '22023';
  end if;
  -- First the settings, like everybody who changes these rows, so no two wait for each other.
  perform 1 from private.site_settings s where s.histories[cardinality(s.histories)] = p_database for update;
  if found then
    update private.deletion_records d set noted_at = now() where d.number = any (p_numbers) and d.noted_at is null;
  end if;
end;
$$;
create function public.recovery_noted(p_database uuid, p_numbers bigint[])
returns void language sql security invoker set search_path = ''
as $$ select private.recovery_noted(p_database, p_numbers); $$;

-- Another database from here on (recovery_reapply and recovery_open of migration 32 change the histories): what
-- its notes and lists say about their numbers is its own.
create function private.number_anew()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update private.deletion_records set number = null, first_list = null, noted_at = null;
  new.numbered := 0;
  new.copy_checked_at := null;
  return new;
end;
$$;
create trigger site_settings_number_anew before update of histories on private.site_settings
  for each row when (old.histories is distinct from new.histories) execute function private.number_anew();

-- As in migration 32, with the numbers.
create or replace function private.next_list(p_if_changed boolean)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  s private.site_settings;
  v_list jsonb;
  v_at timestamptz;
  v_sha256 bytea;
  v_numbered bigint;
begin
  select * into s from private.site_settings for update;
  if s.closed_as = 'restored' then
    raise exception 'This is the restored database. The list comes from the old one, or from its newest copy.'
      using errcode = '55000';
  end if;
  perform private.settle_doubts();
  v_at := clock_timestamp();
  -- Before the list is read: whatever has a number now is on it. A deletion that is finished just after may be on it
  -- as well, but without a number it stays open: 'numbered' does not speak for it.
  v_numbered := private.number_deletions();
  update private.deletion_records set first_list = s.list_seq + 1 where first_list is null and number <= v_numbered;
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
    update private.site_settings set copy_checked_at = v_at where id;
    return null;
  end if;
  -- 'where id': the one row. Supabase refuses a change without a condition when it comes through the API (safeupdate).
  update private.site_settings set list_seq = s.list_seq + 1 where id;
  -- confirmed: the newest copy that is known to have arrived outside. Whoever looks there must find it.
  v_list := v_list || jsonb_build_object('made_at', v_at, 'seq', s.list_seq + 1, 'confirmed', s.copy_seq,
    'numbered', v_numbered);
  return jsonb_build_object('sha256', encode(v_sha256, 'hex'), 'seq', s.list_seq + 1,
    'list', v_list || jsonb_build_object('sum', private.list_sum(v_list)));
end;
$$;
-- As in migration 32, with the time of the last look.
create or replace function private.recovery_copied(p_database uuid, p_seq bigint, p_sha256 text)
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
  update private.site_settings set copy_seq = p_seq, copy_sha256 = decode(p_sha256, 'hex'), copied_at = now(), copy_checked_at = now()
  where id and p_seq > coalesce(copy_seq, 0);
  return true;
end;
$$;
-- As in migration 31, with the two times.
create or replace function private.backup_state()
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
      'jobs', s.jobs_ran_at, 'deleting', s.retention_enabled, 'list', s.copied_at,
      'checked', s.copy_checked_at, 'waiting', (select min(d.deleted_at) from private.open_deletions() d))
    from private.site_settings s);
end;
$$;
revoke all on function private.number_deletions(), private.open_deletions(), private.recovery_note(), private.recovery_noted(uuid, bigint[]),
  private.number_anew()
from public, anon, authenticated, service_role;
grant execute on function private.recovery_note(), private.recovery_noted(uuid, bigint[]) to anon;
revoke all on function public.recovery_note(), public.recovery_noted(uuid, bigint[]) from public, anon, authenticated;
grant execute on function public.recovery_note(), public.recovery_noted(uuid, bigint[]) to anon;
