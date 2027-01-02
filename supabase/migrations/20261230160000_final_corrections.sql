-- Migration 31 · Final corrections before the launch (owner, 2026-12-30, "feature freeze": E1 and
-- sections 4, 5 and 7). Prepared for the owner's review; applied only by the owner, after migration 30.
--
--   1. A registration that nobody confirms for 30 days goes. Never an account whose address was
--      confirmed, that ever signed in, or that has a role; never within a day of a new link.
--      LIKE EVERY PERIOD IT ONLY COUNTS UNTIL THE OWNER SWITCHES DELETION ON.
--   2. An account made without the site's registration page has no declared age. From now on such an
--      account has to declare it before it can comment, react, open protected works, or change its name
--      or picture. ACCOUNTS THAT EXIST ALREADY ARE NOT ASKED AND GET NO RECORD. Reading, help, the
--      data, deleting the account, reporting and switching emails off never wait for it. Nor does such
--      an account count as having accepted the Terms: nobody showed them to it.
--   3. The list of deletions becomes the list of what has to hold after a restore: also who switched
--      reply emails off, which Terms were accepted, decisions, hidden comments, and who may read
--      protected works. Still numbers, codes and times only: no name, address or text.
--   4. A database that was restored after the old one was lost never sends reply emails by itself
--      again: they are off for everybody until each reader switches them on.
--   5. The site's server can copy that list to a place outside this database (private.recovery_copy;
--      docs/runbooks/backup-restore.md, section 5 E). Nothing is sent until its settings exist.
--
-- NO EXISTING ROW IS CHANGED.
--
-- Forward-only. Recovery: recreate the replaced functions from migrations 22 (profiles_accept_terms,
-- with its trigger), 24, 27, 29 and 30; drop the trigger profiles_0_allowed, the new functions and columns.

-- ── 1. Registrations that nobody confirmed ────────────────────────────────────────────────
create or replace function private.kept_for(p_name text)
returns interval
language sql
immutable
set search_path = ''
as $$
  select case p_name
    when 'security' then interval '90 days'
    when 'sign_ins' then interval '90 days'
    when 'unconfirmed' then interval '30 days'
    when 'support' then interval '12 months'
    when 'support_unconfirmed' then interval '2 days'
    when 'notices' then interval '90 days'
    when 'reports' then interval '90 days'
    when 'evidence' then interval '90 days'
    when 'flags' then interval '90 days'
    when 'archive' then interval '90 days'
    when 'email' then interval '30 days'
    when 'analytics' then interval '25 months'
    when 'barred' then interval '12 months'
    when 'deletions' then interval '90 days' end;
$$;

create or replace function private.retention_names()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['security', 'sign_ins', 'unconfirmed', 'support', 'support_unconfirmed', 'notices', 'reports',
               'evidence', 'flags', 'archive', 'email', 'analytics', 'barred', 'deletions'];
$$;

-- As in migration 30, with 'unconfirmed'.
create or replace function private.retention_step(p_name text, p_delete boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kept interval := private.kept_for(p_name);
  -- The same, written into the conditions that use it; not every kind does.
  v_since text := format('now() - %L::interval', v_kept);
  v_table text;
  v_where text;
  v_count integer := 0;
begin
  case p_name
    when 'security' then
      v_table := 'public.audit_log'; v_where := 't.created_at < ' || v_since;
    when 'sign_ins' then
      -- The login service's own records, with network addresses. It may keep them elsewhere instead.
      if to_regclass('auth.audit_log_entries') is null then
        return 0;
      end if;
      v_table := 'auth.audit_log_entries'; v_where := 't.created_at < ' || v_since;
    when 'unconfirmed' then
      -- The address was never confirmed and nobody ever signed in. The time of the last link is the login
      -- service's own column. Whoever confirms while this runs has a newer row, which is left alone.
      v_table := 'auth.users';
      v_where := 't.email_confirmed_at is null and t.last_sign_in_at is null and t.created_at < ' || v_since ||
        ' and coalesce((to_jsonb(t) ->> ''confirmation_sent_at'')::timestamptz, t.created_at) < now() - interval ''1 day'''
        ' and not exists (select 1 from public.user_roles r where r.user_id = t.id)';
    when 'support' then
      v_table := 'private.support_requests'; v_where := 'private.support_closed_at(t) < ' || v_since;
    when 'support_unconfirmed' then
      v_table := 'private.support_requests';
      v_where := 't.confirmed_at is null and t.guest_email is not null and t.created_at < ' || v_since;
    when 'notices' then
      v_table := 'public.notifications'; v_where := 't.created_at < ' || v_since;
    when 'reports' then
      v_table := 'public.comment_reports'; v_where := 't.resolved_at < ' || v_since;
    when 'evidence' then
      v_table := 'private.moderation_evidence';
      v_where := 't.created_at < ' || v_since || ' and private.restriction(t.user_id) is null'
        ' and not private.case_open(t.user_id)';
    when 'flags' then
      -- From the last time it was noticed, closed or not: a flag nobody acted on is not a record.
      v_table := 'private.moderation_flags';
      v_where := 't.last_at < ' || v_since || ' and not private.case_open(t.user_id)';
    when 'archive' then
      -- 90 days and 12 months: written into the row when it is made.
      v_table := 'private.moderation_archive'; v_where := 't.expires_at <= now()';
    when 'barred' then
      v_table := 'private.barred_emails'; v_where := 't.expires_at <= now()';
    when 'email' then
      v_table := 'private.outbox'; v_where := 't.done_at < ' || v_since;
    when 'deletions' then
      v_table := 'private.deletion_records'; v_where := 't.deleted_at < private.deletions_needed_from()';
    when 'analytics' then
      -- private.analytics_purge() has always done this; here it is counted.
      select sum(x.n)::integer into v_count from (
        select count(*) as n from private.analytics_daily t where t.day < (private.analytics_today() - v_kept)::date
        union all
        select count(*) from private.analytics_site_daily t where t.day < (private.analytics_today() - v_kept)::date
        union all
        select count(*) from private.analytics_referrers_daily t where t.day < (private.analytics_today() - v_kept)::date
        union all
        select count(*) from private.analytics_countries_daily t where t.day < (private.analytics_today() - v_kept)::date
        union all
        select count(*) from private.analytics_devices_daily t where t.day < (private.analytics_today() - v_kept)::date) x;
      if p_delete and v_count > 0 then
        perform private.analytics_purge();
      end if;
      return v_count;
  end case;
  if p_delete then
    -- At most 500 at a time, so a run stays short; the next one goes on.
    execute format('delete from %s where ctid in (select t.ctid from %s t where %s limit 500)', v_table, v_table, v_where);
    get diagnostics v_count = row_count;
  else
    execute format('select count(*)::integer from %s t where %s', v_table, v_where) into v_count;
  end if;
  return v_count;
end;
$$;

-- ── 2. The age is declared before an account is used ──────────────────────────────────────
alter table public.profile_settings
  -- Made around the registration page: the declaration is still to come.
  add column age_due boolean not null default false,
  add constraint profile_settings_age_due_check check (not age_due or age_declared is null);

create or replace function private.handle_new_user()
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
  -- What the box beside "Create account" said. The time is the database's own.
  v_age smallint := case when new.raw_user_meta_data ->> 'age_declared' ~ '^(1[3-9]|2[01])$'
                         then (new.raw_user_meta_data ->> 'age_declared')::smallint end;
begin
  if v_name = '' then
    v_name := 'Reader';
  end if;
  insert into public.profiles (id, display_name) values (new.id, v_name);
  -- Without the registration page nobody has asked for an age.
  insert into public.profile_settings (user_id, age_declared, age_declared_at, age_due)
  values (new.id, v_age, case when v_age is not null then now() end, v_age is null);
  -- That page says that whoever registers agrees to the version in force. Anybody else is asked like
  -- every reader for whom a version is waiting.
  insert into public.terms_acceptances (user_id, version)
  select new.id, private.current_terms() where v_age is not null and private.current_terms() is not null;
  return new;
end;
$$;
drop trigger profiles_accept_terms on public.profiles;
drop function private.profiles_accept_terms();

create function private.age_due(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profile_settings s where s.user_id = p_user_id and s.age_due)
    and not exists (select 1 from public.user_roles r where r.user_id = p_user_id and r.role = 'admin');
$$;

create or replace function private.reader_may_take_part(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.terms_due(p_user_id) is null and not private.age_due(p_user_id)
    and coalesce(private.restriction(p_user_id), 0) < 4;
$$;

-- As in migration 24, and 412: the age has not been declared. A report never waits for it; a name and a
-- picture wait for nothing else.
create or replace function private.require_part(p_what text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_level smallint := private.restriction(auth.uid());
begin
  if p_what <> 'profile' then
    if v_level >= 4 then
      raise exception 'This account is suspended.' using errcode = 'PT403';
    elsif v_level >= 2 and p_what = 'comment' then
      raise exception 'Comments are paused for this account.' using errcode = 'PT423';
    end if;
  end if;
  if p_what <> 'report' and private.age_due(auth.uid()) then
    raise exception 'The age has not been confirmed.' using errcode = 'PT412';
  end if;
  if p_what not in ('report', 'profile') and private.terms_due(auth.uid()) is not null then
    raise exception 'The updated Terms of Use are waiting to be accepted.' using errcode = 'PT428';
  end if;
end;
$$;
create trigger profiles_0_allowed before update of display_name, avatar_path on public.profiles
  for each row execute function private.part_allowed('profile');

-- What the reader ticks on the site's own page. Only where it is still to come: nobody can add a
-- declaration to an older account or change one that was made.
create function private.declare_age(p_age integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_age is null or p_age not between 13 and 21 then
    raise exception 'Not an age that is asked for.' using errcode = '22023';
  end if;
  update public.profile_settings s set age_declared = p_age, age_declared_at = now(), age_due = false
  where s.user_id = auth.uid() and s.age_due;
end;
$$;

drop function public.reader_state();
drop function private.reader_state();
create function private.reader_state()
returns table (unread integer, terms text, restriction smallint, age boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select private.unread_notifications(), private.terms_due(auth.uid()), private.restriction(auth.uid()),
         private.age_due(auth.uid())
  where auth.uid() is not null;
$$;

-- ── 3. What has to hold after a restore ───────────────────────────────────────────────────
alter table private.site_settings
  -- 'source': the old database, closed so that its last list is really the last.
  add column closed_as text check (closed_as in ('source', 'restored')),
  add column list_final boolean,
  -- The copy outside this database: a fingerprint of what was sent, and when.
  add column copy_sha256 bytea,
  add column copied_at timestamptz;

create or replace function private.deletion_list()
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if (select s.closed_as = 'restored' from private.site_settings s) then
    raise exception 'This is the restored database. The list comes from the old one, or from its newest copy.'
      using errcode = '55000';
  end if;
  return jsonb_build_object(
    'format', 'gauruh-deletions', 'version', 2, 'made_at', now(),
    -- Nothing can have changed after it: the database was closed before it was written.
    'final', (select s.closed_as is not distinct from 'source' from private.site_settings s),
    'records', (select coalesce(jsonb_agg(jsonb_build_array(d.kind, d.id, d.deleted_at) order by d.deleted_at, d.id), '[]'::jsonb)
                from private.deletion_records d),
    'barred', (select coalesce(jsonb_agg(jsonb_build_array(encode(b.mark, 'hex'), b.expires_at) order by b.expires_at, b.mark), '[]'::jsonb)
               from private.barred_emails b where b.expires_at > now()),
    -- Who has switched reply emails off.
    'silent', (select coalesce(jsonb_agg(s.user_id order by s.user_id), '[]'::jsonb)
               from public.profile_settings s where not s.reply_emails),
    'terms', (select coalesce(jsonb_agg(jsonb_build_array(a.user_id, a.version, a.accepted_at) order by a.accepted_at, a.user_id), '[]'::jsonb)
              from public.terms_acceptances a),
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
               from private.work_access_grants g));
end;
$$;

-- restored (what restore-db.sh does): a copy, which stays closed until the list has been applied.
-- source: the old database, so that nothing changes between its last list and the switch.
drop function private.recovery_close();
create function private.recovery_close(p_as text default 'restored')
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_as is null or p_as not in ('source', 'restored') then
    raise exception 'source or restored.' using errcode = '22023';
  end if;
  revoke usage on schema public from public, anon, authenticated;
  -- Closing it twice changes nothing: the restored data is what was there at the first time.
  update private.site_settings set closed_at = now(), closed_as = p_as, reconciled_at = null, jobs_ran_at = null,
    list_final = null, copy_sha256 = null, copied_at = null
  where closed_at is null;
end;
$$;

-- As in migration 29, with what else has to hold.
create or replace function private.recovery_reapply(p_list jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_back jsonb;
  v_archive bigint;
  v_closed timestamptz := (select s.closed_at from private.site_settings s where s.closed_as = 'restored');
  v_final boolean := coalesce(p_list -> 'final' = 'true'::jsonb, false);
  v_count integer;
begin
  if v_closed is null then
    raise exception 'Close the restored database first: select private.recovery_close();' using errcode = '55000';
  end if;
  if p_list ->> 'format' is distinct from 'gauruh-deletions' or p_list ->> 'version' is distinct from '2'
    or jsonb_typeof(p_list -> 'final') is distinct from 'boolean'
    or (p_list ->> 'made_at')::timestamptz is null
    or exists (
      select 1 from unnest(array['records', 'barred', 'silent', 'terms', 'decisions', 'hidden', 'keys', 'grants']) n
      where jsonb_typeof(p_list -> n) is distinct from 'array') then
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

  -- Decisions: as they stood last. One made after the backup comes back without its reason.
  update public.account_decisions d
  set level = (x ->> 2)::smallint, ends_at = (x ->> 5)::timestamptz, over_at = (x ->> 6)::timestamptz,
      over_how = x ->> 7, told_at = (x ->> 8)::timestamptz
  from jsonb_array_elements(p_list -> 'decisions') x
  where d.id = (x ->> 0)::uuid
    and (d.level, d.ends_at, d.over_at, d.over_how, d.told_at)
      is distinct from ((x ->> 2)::smallint, (x ->> 5)::timestamptz, (x ->> 6)::timestamptz, x ->> 7, (x ->> 8)::timestamptz);
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('decisions_changed', v_count);
  with made as (
    insert into public.account_decisions (id, user_id, level, category, reason, made_at, ends_at, over_at, over_how, told_at)
    select (x ->> 0)::uuid, (x ->> 1)::uuid, (x ->> 2)::smallint, x ->> 3,
           'The written reason was lost when the website was restored from a backup. Help & Support can tell you more. · '
           'जगेडा प्रतिलिपिबाट वेबसाइट फिर्ता ल्याउँदा लेखिएको कारण हरायो। थप जानकारीका लागि सहायता केन्द्रमा सम्पर्क गर्नुहोस्।',
           (x ->> 4)::timestamptz, (x ->> 5)::timestamptz, (x ->> 6)::timestamptz, x ->> 7, (x ->> 8)::timestamptz
    from jsonb_array_elements(p_list -> 'decisions') x
    where exists (select 1 from public.profiles p where p.id = (x ->> 1)::uuid)
    on conflict (id) do nothing returning id, made_at, level)
  insert into private.decision_events (decision_id, at, what, level, note)
  select m.id, m.made_at, 'made', m.level, 'From the list after a restore; the written reason is lost.' from made m;
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('decisions_added', v_count);

  -- Hidden after the backup: not public again. One that was shown again since then stays hidden until
  -- the author looks at it.
  update public.comments c set status = (x ->> 1)::public.comment_status
  from jsonb_array_elements(p_list -> 'hidden') x where c.id = (x ->> 0)::uuid and c.status = 'approved';
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('comments_hidden', v_count);

  -- What was really accepted, with its own time, and only versions this database knows. The others are
  -- asked for again.
  insert into public.terms_acceptances (user_id, version, accepted_at)
  select (x ->> 0)::uuid, x ->> 1, (x ->> 2)::timestamptz from jsonb_array_elements(p_list -> 'terms') x
  where exists (select 1 from public.profiles p where p.id = (x ->> 0)::uuid)
    and exists (select 1 from public.policy_versions v where v.policy = 'terms' and v.version = x ->> 1
                and v.effective_at <= (x ->> 2)::timestamptz)
  on conflict do nothing;
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('terms_added', v_count);

  -- Protected works: a key that was changed or withdrawn since then opens nothing any more (the author
  -- sets a new one), and only who still had access keeps it.
  update private.work_access_keys k set key_hash = null, key_version = greatest(k.key_version, (x ->> 1)::integer)
  from jsonb_array_elements(p_list -> 'keys') x
  where k.work_id = (x ->> 0)::uuid and k.key_hash is not null
    and (k.key_version <> (x ->> 1)::integer or not (x ->> 2)::boolean);
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('keys_withdrawn', v_count);
  delete from private.work_access_grants g
  where not exists (select 1 from jsonb_array_elements(p_list -> 'grants') x
                    where (x ->> 0)::uuid = g.user_id and (x ->> 1)::uuid = g.work_id
                      and (x ->> 2)::integer = g.key_version);
  get diagnostics v_count = row_count;
  v_back := v_back || jsonb_build_object('grants_ended', v_count);

  -- Reply emails. After the old database's own last list: exactly as each reader had it. Otherwise
  -- somebody may have switched them off after the list was written: off for everybody, and a notice.
  if v_final then
    update public.profile_settings s set reply_emails = not ((p_list -> 'silent') ? s.user_id::text)
    where s.reply_emails = ((p_list -> 'silent') ? s.user_id::text);
    get diagnostics v_count = row_count;
    v_back := v_back || jsonb_build_object('emails_corrected', v_count);
  else
    with off as (
      update public.profile_settings s set reply_emails = false where s.reply_emails returning s.user_id)
    insert into public.notifications (user_id, kind)
    select o.user_id, 'emails_off' from off o
    where not (p_list -> 'silent') ? o.user_id::text
      and not exists (select 1 from public.user_roles r where r.user_id = o.user_id and r.role = 'admin');
    get diagnostics v_count = row_count;
    v_back := v_back || jsonb_build_object('emails_off', v_count);
  end if;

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
  update private.site_settings set reconciled_at = now(), list_final = v_final;
  return v_back;
end;
$$;

-- A restored database opens after a final list, or after the newest copy when somebody states that the
-- old database is lost: what happened after that copy is unknown. The old one opens again as it was.
drop function private.recovery_open();
create function private.recovery_open(p_source_lost boolean default false)
returns void
language plpgsql
set search_path = ''
as $$
declare
  s private.site_settings;
begin
  select * into s from private.site_settings;
  if s.closed_at is not null and s.closed_as is distinct from 'source' then
    if s.reconciled_at is null or s.reconciled_at < s.closed_at then
      raise exception 'The list of deletions has not been applied. The database stays closed.' using errcode = '55000';
    elsif not s.list_final and p_source_lost is not true then
      raise exception 'This is not the last list of the old database. Close that one and write its last list, or state that it is lost.'
        using errcode = '55000';
    end if;
  end if;
  if exists (select 1 from private.recovery_left() x where x.left_over > 0) then
    raise exception 'Something on the list is still there. The database stays closed.' using errcode = '55000';
  end if;
  grant usage on schema public to public, anon, authenticated;
  update private.site_settings set closed_at = null, closed_as = null;
end;
$$;

-- When the stored files are lost as well: profile pictures fall back to the first letter, and a help
-- request no longer names pictures that are not there. The answer lists the open requests it concerns,
-- so the author can ask again. Words are never changed.
create function private.recovery_files_lost()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_avatars integer;
  v_refs jsonb;
begin
  if (select s.closed_as is distinct from 'restored' from private.site_settings s) then
    raise exception 'Only for a restored, closed database.' using errcode = '55000';
  end if;
  update public.profiles p set avatar_path = null where p.avatar_path is not null;
  get diagnostics v_avatars = row_count;
  select coalesce(jsonb_agg(distinct r.ref), '[]'::jsonb) into v_refs
  from private.support_files f join private.support_requests r on r.id = f.request_id
  where private.support_status(r) <> 'closed';
  delete from private.support_files;
  delete from private.file_removals;
  return jsonb_build_object('pictures', v_avatars, 'requests', v_refs);
end;
$$;

-- ── 4. A copy outside this database ───────────────────────────────────────────────────────
-- For the site's server only: the list, when something of it has changed since the last copy or that
-- one is a day old; otherwise null. The server seals it before it leaves (src/lib/recovery/copy.ts).
create function private.recovery_copy()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_list jsonb;
  v_sha256 bytea;
begin
  perform private.require_server();
  v_list := private.deletion_list();
  v_sha256 := extensions.digest((v_list - 'made_at')::text, 'sha256');
  if exists (select 1 from private.site_settings s
             where s.copy_sha256 = v_sha256 and s.copied_at > now() - interval '1 day') then
    return null;
  end if;
  return jsonb_build_object('list', v_list, 'sha256', encode(v_sha256, 'hex'));
end;
$$;
create function private.recovery_copied(p_sha256 text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_server();
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'Not a fingerprint.' using errcode = '22023';
  end if;
  update private.site_settings set copy_sha256 = decode(p_sha256, 'hex'), copied_at = now();
end;
$$;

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
      'jobs', s.jobs_ran_at, 'deleting', s.retention_enabled, 'list', s.copied_at)
    from private.site_settings s);
end;
$$;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'reply', 'policy', 'decision', 'decision_changed', 'decision_over', 'appeal_answered',
  'report_reviewed', 'support_reply', 'support_status', 'emails_off'));

-- ── 5. Who may call what ──────────────────────────────────────────────────────────────────
revoke all on function private.age_due(uuid), private.declare_age(integer), private.reader_state(),
  private.recovery_close(text), private.recovery_open(boolean), private.recovery_files_lost(),
  private.recovery_copy(), private.recovery_copied(text)
from public, anon, authenticated, service_role;
grant execute on function private.declare_age(integer), private.reader_state() to authenticated;
grant execute on function private.recovery_copy(), private.recovery_copied(text) to anon;

create function public.reader_state()
returns table (unread integer, terms text, restriction smallint, age boolean)
language sql stable security invoker set search_path = ''
as $$ select * from private.reader_state(); $$;
create function public.declare_age(p_age integer)
returns void language sql security invoker set search_path = ''
as $$ select private.declare_age(p_age); $$;
create function public.recovery_copy()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.recovery_copy(); $$;
create function public.recovery_copied(p_sha256 text)
returns void language sql security invoker set search_path = ''
as $$ select private.recovery_copied(p_sha256); $$;
revoke all on function public.reader_state(), public.declare_age(integer), public.recovery_copy(),
  public.recovery_copied(text) from public, anon, authenticated;
grant execute on function public.reader_state(), public.declare_age(integer) to authenticated;
grant execute on function public.recovery_copy(), public.recovery_copied(text) to anon;
