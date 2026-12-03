-- Structure and security fingerprint for the restore drill: category|item lines covering RLS,
-- policies, constraints, indexes, triggers, functions, privileges, roles and default
-- privileges of the app schemas. Compared between source and restored copy, NEVER printed.
\pset tuples_only on
\pset format unaligned
with app_tables as (
  select c.oid, n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private') and c.relkind in ('r', 'p')
), app_functions as (
  select p.oid, n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and p.prokind in ('f', 'p')
), app_roles(r) as (values ('anon'), ('authenticated'), ('service_role'), ('authenticator')),
lines as (
  select 'rls|' || nspname || '.' || relname || '|' || relrowsecurity || '|' || relforcerowsecurity as l from app_tables
  union all
  select 'policy|' || schemaname || '.' || tablename || '|' || policyname || '|' || permissive || '|' || cmd
         || '|' || array_to_string(roles, ',') || '|' || md5(coalesce(qual, '')) || '|' || md5(coalesce(with_check, ''))
  from pg_policies where schemaname in ('public', 'private', 'storage')
  union all
  select 'constraint|' || t.nspname || '.' || t.relname || '|' || co.conname || '|' || pg_get_constraintdef(co.oid)
  from pg_constraint co join app_tables t on t.oid = co.conrelid
  union all
  select 'index|' || schemaname || '.' || tablename || '|' || indexname || '|' || indexdef
  from pg_indexes where schemaname in ('public', 'private')
  union all
  select 'trigger|' || t.nspname || '.' || t.relname || '|' || tg.tgname || '|' || pg_get_triggerdef(tg.oid)
  from pg_trigger tg join app_tables t on t.oid = tg.tgrelid where not tg.tgisinternal
  union all
  select 'trigger|storage.objects|' || tg.tgname || '|' || pg_get_triggerdef(tg.oid)
  from pg_trigger tg join pg_class c on c.oid = tg.tgrelid join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'storage' and c.relname = 'objects' and not tg.tgisinternal
    and pg_get_triggerdef(tg.oid) ~ '(public|private)\.'
  union all
  select 'function|' || nspname || '.' || proname || '(' || args || ')|' || md5(pg_get_functiondef(oid)) from app_functions
  union all
  select 'table-privilege|' || t.nspname || '.' || t.relname || '|' || r || '|'
         || string_agg(p || '=' || has_table_privilege(r, t.oid, p), ',' order by p)
  from app_tables t cross join app_roles
       cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p
  group by t.nspname, t.relname, r
  union all
  select 'function-privilege|' || f.nspname || '.' || f.proname || '(' || f.args || ')|' || r || '|'
         || has_function_privilege(r, f.oid, 'EXECUTE')
  from app_functions f cross join app_roles
  union all
  select 'schema-privilege|' || n || '|' || r || '|' || has_schema_privilege(r, n, 'USAGE')
  from unnest(array['public', 'private']) n cross join app_roles
  union all
  select 'role|' || rolname || '|' || concat_ws(',', rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolbypassrls)
  from pg_roles where rolname in (select r from app_roles)
  union all
  select 'membership|' || m.rolname || '<-' || g.rolname
  from pg_auth_members am join pg_roles m on m.oid = am.member join pg_roles g on g.oid = am.roleid
  where m.rolname in (select r from app_roles) or g.rolname in (select r from app_roles)
  union all
  select 'default-privilege|' || pg_get_userbyid(d.defaclrole) || '|' || coalesce(n.nspname, '*') || '|'
         || d.defaclobjtype::text || '|' || array_to_string(array(select unnest(d.defaclacl)::text order by 1), ',')
  from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace
  where pg_get_userbyid(d.defaclrole) = 'postgres' and n.nspname in ('public', 'private')
)
select regexp_replace(l, '\s+', ' ', 'g') from lines order by 1; -- one line per item
