-- Migration 26 · How long things are kept, in one place, and the regular job (owner, 2026-12-28;
-- design docs/plans/four-batches-design.md, section 7). Prepared for the owner's review; applied
-- only by the owner, after migration 25.
--
-- NOTHING IS DELETED UNTIL THE OWNER SWITCHES IT ON. Until then the job only counts what would go:
--   select * from private.retention_due();                                     -- look
--   update private.site_settings set retention_enabled = true;                 -- switch on
-- Both in the SQL Editor, by the owner. Backups are separate (docs/runbooks/backup-restore.md).
--
--   security records (audit_log)                      90 days
--   help requests with messages and pictures          12 months after their final closure (14 days
--                                                     after resolving, unless the author closed them)
--   guests' requests that were never confirmed        2 days
--   notices in the account                            90 days; a running restriction and an open
--                                                     appeal are read from the decision itself
--   resolved reports; kept words of reported comments 90 days, not while a case is open
--   anonymous case records of deleted accounts        90 days
--   finished rows of the email queue                  30 days (no address and no content)
--
-- A help request that is still open has no starting point and stays. The Studio points it out after 30,
-- 60 and 90 days without news (migration 25); the author decides, nothing closes it by itself.
--
-- Forward-only. Recovery: drop the functions; nothing refers to them.

create function private.retention_step(p_name text, p_delete boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table text;
  v_where text;
  v_count integer;
begin
  case p_name
    when 'security' then
      v_table := 'public.audit_log'; v_where := 't.created_at < now() - interval ''90 days''';
    when 'support' then
      v_table := 'private.support_requests';
      v_where := 'private.support_closed_at(t) < now() - interval ''12 months''';
    when 'support_unconfirmed' then
      v_table := 'private.support_requests';
      v_where := 't.confirmed_at is null and t.guest_email is not null and t.created_at < now() - interval ''2 days''';
    when 'notices' then
      v_table := 'public.notifications'; v_where := 't.created_at < now() - interval ''90 days''';
    when 'reports' then
      v_table := 'public.comment_reports'; v_where := 't.resolved_at < now() - interval ''90 days''';
    when 'evidence' then
      v_table := 'private.moderation_evidence';
      v_where := 't.created_at < now() - interval ''90 days'' and private.restriction(t.user_id) is null'
        ' and not exists (select 1 from public.appeals a where a.user_id = t.user_id and a.outcome is null)';
    when 'archive' then
      v_table := 'private.moderation_archive'; v_where := 't.expires_at <= now()';
    when 'email' then
      v_table := 'private.outbox'; v_where := 't.done_at < now() - interval ''30 days''';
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

create function private.retention_due()
returns table (name text, rows integer)
language sql
stable
security definer
set search_path = ''
as $$
  select n, private.retention_step(n, false)
  from unnest(array['security', 'support', 'support_unconfirmed', 'notices', 'reports', 'evidence',
                    'archive', 'email']) n;
$$;

-- Run by the site's server, every minute or so. Two runs at once: the second does nothing.
create function private.run_jobs()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_on boolean;
  v_told integer;
  v_due jsonb;
begin
  perform private.require_server();
  if not pg_try_advisory_xact_lock(hashtextextended('jobs', 0)) then
    return jsonb_build_object('busy', true);
  end if;
  v_told := private.tell_ended();
  -- Short-lived fingerprints, tickets and keys that have run out: they are technical, not records.
  delete from private.report_events e where e.created_at < now() - interval '2 days';
  delete from private.comment_attempts a where a.created_at < now() - interval '1 day';
  delete from private.support_events e where e.created_at < now() - interval '1 hour';
  delete from private.support_keys k where k.expires_at <= now();
  delete from private.file_tickets t where t.until <= now();
  -- A picture that never arrived is not part of its message.
  delete from private.support_files f where f.stored_at is null and f.created_at < now() - interval '1 hour';
  select s.retention_enabled into v_on from private.site_settings s;
  select jsonb_object_agg(n, private.retention_step(n, v_on)) into v_due
  from unnest(array['security', 'support', 'support_unconfirmed', 'notices', 'reports', 'evidence',
                    'archive', 'email']) n;
  return jsonb_build_object('told', v_told, 'deleting', v_on, 'retention', v_due);
end;
$$;

revoke all on function private.retention_step(text, boolean), private.retention_due(), private.run_jobs()
  from public, anon, authenticated;
grant execute on function private.run_jobs() to anon, authenticated;
create function public.run_jobs()
returns jsonb language sql security invoker set search_path = ''
as $$ select private.run_jobs(); $$;
revoke all on function public.run_jobs() from public, anon, authenticated;
grant execute on function public.run_jobs() to anon, authenticated;
