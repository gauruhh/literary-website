-- Row count and content hash of every table in the app schemas; identical output before a
-- backup and after a restore proves the data came back unchanged.
\pset tuples_only on
\pset format unaligned
select format(
  'select %L || ''|'' || count(*) || ''|'' || md5(coalesce(string_agg(x::text, E''\n'' order by x::text), '''')) from %I.%I x',
  n.nspname || '.' || c.relname, n.nspname, c.relname)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and n.nspname in ('public', 'private')
order by n.nspname, c.relname
\gexec
