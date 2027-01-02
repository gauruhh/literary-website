-- Structural guards: properties that must hold for every table and function, including
-- ones added in later phases.
begin;
select no_plan();

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'RLS is enabled on every table in public'
);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p')
       and not exists (select 1 from pg_policy p where p.polrelid = c.oid) $$,
  'every table in public has at least one explicit policy'
);

-- Functions created by extensions (e.g. pgTAP) are not ours to police: exclude them by their
-- pg_depend 'e' (extension member) entry.
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef
       and p.proname <> 'custom_access_token_hook'
       and not exists (select 1 from pg_depend d
                       where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e') $$,
  'the only SECURITY DEFINER function exposed in public is the auth hook'
);
select has_function('public', 'custom_access_token_hook', array['jsonb'],
  'the auth hook exists');

select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
       -- Migration 12 (Phase 4 R4): the one allow-listed read, an invoker wrapper that returns
       -- only the served copies of a public work's cover and PDF (tested in 100_*).
       and p.proname <> 'work_served_media'
       -- Migration 14 (Phase 5 C7): the catalogue's allow-listed fields of every listed work,
       -- an invoker wrapper as well (tested in 120_*).
       and p.proname <> 'catalogue_works'
       -- Migration 15 (Phase 6): recording one analytics event, an invoker wrapper that writes
       -- only aggregates and short-lived identifiers (tested in 130_*).
       and p.proname <> 'record_visit'
       -- Migration 16 (FR-07): the served copies of a work's published figures that the caller
       -- may load, an invoker wrapper over is_media_public (tested in 140_*).
       and p.proname <> 'work_figure_media'
       -- Migration 21: the link in a reply email that ends them (an unguessable number), and the
       -- email queue, which answers only the site's own server (tested in 210_*).
       and p.proname not in ('stop_reply_emails', 'claim_mail', 'finish_mail')
       -- Migration 24: where a comment is hidden for now (its place, never its words; 240_*).
       and p.proname <> 'comment_placeholders'
       -- Migrations 25 and 26: Help & Support is open to guests and the job runs without a session;
       -- each asks for the site's server key when there is no signed-in reader (250_*, 260_*).
       and p.proname not in ('support_send', 'support_file_stored', 'support_file', 'support_open',
                             'support_reply', 'claim_removals', 'finish_removals', 'run_jobs')
       -- Migration 28: asked by the site's server when somebody registers (280_*).
       and p.proname <> 'refuse_registration'
       -- Refused without the site server's own key (migration 31).
       and p.proname not in ('recovery_copy', 'recovery_copied')
       -- The same (migration 33).
       and p.proname not in ('recovery_note', 'recovery_noted')
       and not exists (select 1 from pg_depend d
                       where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e') $$,
  'anon cannot execute any function in public, except the allow-listed ones'
);
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') and p.prosecdef
       and not exists (select 1 from pg_depend d
                       where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e') $$,
  'and every allow-listed one is SECURITY INVOKER'
);
select ok(
  (select not p.prosecdef from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'work_figure_media'),
  'the allow-listed figure read is SECURITY INVOKER'
);
select ok(
  (select not p.prosecdef from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'record_visit'),
  'the allow-listed analytics recorder is SECURITY INVOKER'
);
select ok(
  (select not p.prosecdef from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'work_served_media'),
  'the allow-listed public read is SECURITY INVOKER'
);
select ok(
  (select not p.prosecdef from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'catalogue_works'),
  'the allow-listed catalogue read is SECURITY INVOKER'
);

select ok(
  not has_function_privilege('authenticated', 'public.custom_access_token_hook(jsonb)', 'execute'),
  'readers cannot call the access token hook'
);
select ok(
  has_function_privilege('supabase_auth_admin', 'public.custom_access_token_hook(jsonb)', 'execute'),
  'Supabase Auth can call the access token hook'
);

select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') and p.prosecdef
       and not exists (select 1 from pg_depend d
                       where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg
                       where cfg like 'search_path=%') $$,
  'every SECURITY DEFINER function pins search_path'
);

select is_empty(
  $$ select c.conrelid::regclass::text || '.' || c.conname
     from pg_constraint c join pg_namespace n on n.oid = c.connamespace
     where c.contype = 'f' and n.nspname = 'public'
       and not exists (
         select 1 from pg_index i
         where i.indrelid = c.conrelid
           and array(select unnest((i.indkey::int2[])[0:array_length(c.conkey, 1) - 1])) = c.conkey
       ) $$,
  'every foreign key is covered by an index'
);

select ok(
  not has_table_privilege('anon', 'public.work_drafts', 'select')
  and not has_table_privilege('anon', 'public.work_section_drafts', 'select'),
  'anon has no privileges on draft tables'
);

select ok(
  not has_table_privilege('authenticated', 'public.audit_log', 'insert')
  and not has_table_privilege('authenticated', 'public.audit_log', 'update')
  and not has_table_privilege('authenticated', 'public.audit_log', 'delete'),
  'the audit log cannot be written through the Data API'
);

select ok(
  not has_column_privilege('authenticated', 'public.comments', 'status', 'insert')
  and not has_column_privilege('authenticated', 'public.comments', 'user_id', 'insert')
  and not has_column_privilege('authenticated', 'public.comments', 'user_id', 'update'),
  'readers cannot supply comment status or author'
);

-- ST-16 (Phase 6, amendment A2): no analytics column can hold an address, a user agent, an
-- account or a secret, whatever later migrations add.
select is_empty(
  $$ select c.table_name || '.' || c.column_name
     from information_schema.columns c
     where c.table_schema = 'private' and c.table_name like 'analytics\_%'
       and (c.data_type in ('inet', 'cidr', 'macaddr', 'macaddr8')
            or c.column_name ~* '(^|_)(ip|ips|inet|addr|address|ua|agent|user|uid|email|key|token|query|session)(_|$)'
            or c.column_name ~* 'user_agent|user_id|prehash|password') $$,
  'no analytics column can hold an IP address, user agent, account, key, token or query (ST-16)'
);

select * from finish();
rollback;
