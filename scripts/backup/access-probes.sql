-- Representative access-control checks on a RESTORED copy (never on the live database: the
-- write probe calls a function). Each probe raises 'PROBE FAILED' on a violation; output is
-- one "probe ok" line each, no data.
-- A restored copy is closed. Each probe then gives visitors and readers the use of the schema inside its
-- own transaction, which nobody else sees and which is always rolled back.
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
select not has_schema_privilege('anon', 'public', 'usage') as closed \gset
select set_config('drill.published', count(*)::text, false) from public.works
  where status = 'published' and deleted_at is null and published_at <= now() \g /dev/null
select set_config('drill.drafts', count(*)::text, false) from public.work_drafts \g /dev/null
select set_config('drill.admin', coalesce((select user_id::text from public.user_roles where role = 'admin' order by granted_at limit 1), ''), false) \g /dev/null

-- 1. Visitors (anon) see exactly the published works and nothing private.
begin;
\if :closed
grant usage on schema public to anon, authenticated;
\endif
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true) \g /dev/null
do $$ declare n bigint; begin
  select count(*) into n from public.works;
  if n <> current_setting('drill.published')::bigint then
    raise exception 'PROBE FAILED: visitors see % works, expected %', n, current_setting('drill.published'); end if;
  begin select count(*) into n from public.work_drafts; exception when insufficient_privilege then n := 0; end;
  if n > 0 then raise exception 'PROBE FAILED: visitors can read drafts'; end if;
  begin select count(*) into n from public.audit_log; exception when insufficient_privilege then n := 0; end;
  if n > 0 then raise exception 'PROBE FAILED: visitors can read the audit log'; end if;
  begin select count(*) into n from public.work_revisions; exception when insufficient_privilege then n := 0; end;
  if n > 0 then raise exception 'PROBE FAILED: visitors can read revisions'; end if;
  begin
    perform public.publish_work(gen_random_uuid(), 1);
    raise exception 'PROBE FAILED: visitors could call publish_work';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
select 'probe ok: visitors see only published works and cannot read or publish drafts';

-- 2. A signed-in non-admin reader sees no drafts, revisions or audit log.
begin;
\if :closed
grant usage on schema public to anon, authenticated;
\endif
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-00000000d71a","aal":"aal2"}', true) \g /dev/null
do $$ declare n bigint; begin
  select count(*) into n from public.work_drafts;
  if n > 0 then raise exception 'PROBE FAILED: a reader can read drafts'; end if;
  select count(*) into n from public.audit_log;
  if n > 0 then raise exception 'PROBE FAILED: a reader can read the audit log'; end if;
  select count(*) into n from public.work_revisions;
  if n > 0 then raise exception 'PROBE FAILED: a reader can read revisions'; end if;
  select count(*) into n from public.works;
  if n <> current_setting('drill.published')::bigint then raise exception 'PROBE FAILED: a reader sees unpublished works'; end if;
end $$;
rollback;
select 'probe ok: signed-in readers see no drafts, revisions or audit log';

-- 3. The administrator without MFA (aal1) sees no drafts; with MFA (aal2) sees all of them.
begin;
\if :closed
grant usage on schema public to anon, authenticated;
\endif
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('role','authenticated','sub',current_setting('drill.admin'),'aal','aal1')::text, true) \g /dev/null
do $$ declare n bigint; begin
  if current_setting('drill.admin') = '' then raise exception 'PROBE FAILED: no administrator role restored'; end if;
  select count(*) into n from public.work_drafts;
  if n > 0 then raise exception 'PROBE FAILED: the administrator without MFA can read drafts'; end if;
end $$;
select set_config('request.jwt.claims',
  json_build_object('role','authenticated','sub',current_setting('drill.admin'),'aal','aal2')::text, true) \g /dev/null
do $$ declare n bigint; begin
  select count(*) into n from public.work_drafts;
  if n <> current_setting('drill.drafts')::bigint then
    raise exception 'PROBE FAILED: the administrator with MFA sees % of % drafts', n, current_setting('drill.drafts'); end if;
end $$;
rollback;
select 'probe ok: drafts need the administrator role and MFA (aal2)';
