-- Migration 19 · Phase 7 P7-8 A: one reaction per reader and work (owner, 2026-12-27; replaces
-- "each reader may give each kind once" of FR-14). Prepared for the owner's review; applied only
-- by the owner, after a pre-migration Backup. It does not depend on migrations 17 and 18.
--
--   A new reaction replaces the reader's earlier one on the same work, inside the insert itself
--   and whoever sends it: the website, a second tab or a direct API request. One reader's
--   reactions to one work are decided one at a time (a transaction lock), so requests that
--   arrive together end with exactly one, the last to be decided.
--
-- Nothing else changes: the table, its key, the five stored names, the policies, the grants, the
-- limits (30 a minute, 300 a day) and the totals' triggers stay as they are. A refused insert
-- (an unreadable work, too many requests, the same reaction again) is undone as a whole, so the
-- earlier reaction is still there.
--
-- NO EXISTING ROW IS CHANGED OR DELETED. A reader who gave several reactions to a work before
-- this rule keeps them until they next react to that work. For that reason there is no unique
-- index on (work_id, user_id): it could only be created after removing those older rows, which
-- is the owner's decision.
--
-- Forward-only. Recovery: recreate private.reactions_before_insert() from migration 13.

create or replace function private.reactions_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.user_id := auth.uid();
    new.created_at := now();
    perform private.take_rate('reaction', 30, 300);
    -- One reader's choice for one work at a time. The delete below is a new statement, so it
    -- sees what a request that held this lock before has committed.
    perform pg_advisory_xact_lock(
      hashtextextended('reaction:' || new.user_id::text || ':' || new.work_id::text, 0)
    );
    -- With the reader's own rights: the policy "reactions: remove own" allows only their rows.
    delete from public.reactions r
    where r.work_id = new.work_id and r.user_id = new.user_id and r.kind <> new.kind;
  end if;
  return new;
end;
$$;
