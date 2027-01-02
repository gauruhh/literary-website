-- Data fingerprint for the restore drill: one line per table (name|rows|content hash) for the
-- app schemas and the stable auth tables. Written to a file, compared, NEVER printed (the
-- drill prints only aggregate results). Run inside a READ ONLY transaction on the source.
\pset tuples_only on
\pset format unaligned
select format(
  'select %L || ''|'' || count(*) || ''|'' || md5(coalesce(string_agg(x::text, E''\n'' order by x::text), '''')) from %I.%I x',
  n.nspname || '.' || c.relname, n.nspname, c.relname)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p')
  and (n.nspname in ('public', 'private')
       or (n.nspname = 'auth' and c.relname in ('users', 'identities', 'mfa_factors'))
       or (n.nspname = 'storage' and c.relname in ('buckets', 'objects')))
  -- Phase 6 (A4): short-lived analytics identifiers are deliberately not backed up.
  and not (n.nspname = 'private'
           and c.relname in ('analytics_salts', 'analytics_visitors', 'analytics_visitor_works'))
  -- The list of deletions has a sealed file of its own (deletion-list.sh).
  and not (n.nspname = 'private' and c.relname = 'deletion_records')
order by n.nspname, c.relname
\gexec
