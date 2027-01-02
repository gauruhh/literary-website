-- Migration 20 · Phase 7 P7-8 A: who reacted, for signed-in readers (owner, 2026-12-27; changes
-- "only the author sees who reacted" of FR-14). Prepared for the owner's review; applied only by
-- the owner, after migration 19 and a pre-migration Backup, and only once the website shows its
-- notice beside the reactions ("Signed-in readers can see your name and reaction.").
--
--   A signed-in reader who may read a work can list its reactions: display name, whether there is
--   a picture, and the reaction, 20 at a time, all or one kind. Nobody else can: `anon` has no
--   right to the functions, and a protected work needs current access, checked at every call.
--
-- NO EARLIER REACTION GETS A NAME. `shown_as` stays null on every row that exists today: those
-- are counted, never listed. A reaction given (or changed) from now on gets a random number of
-- its own; that number, never the account's, is what the list and the picture address use.
-- Readers cannot set it (the insert privilege covers work_id and kind only).
--
-- The table's policies are unchanged: a reader still reads only their own rows directly.
-- No time is given out: the list is newest first, without saying when anyone reacted.
--
-- Known limit, as for comments since migration 5: reaction_picture() returns the stored name of
-- the picture, which contains the account number, because the website may not use the service
-- role here. The website itself never passes it on; a signed-in reader who calls the database
-- directly could see it. The number opens nothing.
--
-- Forward-only. Recovery: drop the four functions; the column may stay.

alter table public.reactions add column shown_as uuid;
alter table public.reactions alter column shown_as set default gen_random_uuid();
comment on column public.reactions.shown_as is
  'The number this reaction is listed under to signed-in readers; null: given before names were shown, counted only.';

create unique index reactions_shown_as_idx on public.reactions (shown_as);
create index reactions_shown_order_idx on public.reactions (work_id, created_at desc, shown_as desc)
  where shown_as is not null;

-- 21 rows: 20 to show, and whether there are more. `p_after`: the numbers of the page before;
-- the list goes on after the last of them that still exists.
create function private.work_reactions(
  p_work_id uuid, p_kind public.reaction_kind, p_after uuid[]
)
returns table (ref uuid, display_name text, has_picture boolean, kind public.reaction_kind)
language sql
stable
security definer
set search_path = ''
as $$
  with place as (
    select r.created_at, r.shown_as
    from public.reactions r
    where r.work_id = p_work_id and r.shown_as = any (p_after)
    order by r.created_at, r.shown_as
    limit 1
  )
  select r.shown_as, p.display_name, p.avatar_path is not null, r.kind
  from public.reactions r
  join public.profiles p on p.id = r.user_id
  where (select auth.uid()) is not null
    and (select private.can_read_work(p_work_id))
    and r.work_id = p_work_id
    and r.shown_as is not null
    and (p_kind is null or r.kind = p_kind)
    and (
      p_after is null
      or (r.created_at, r.shown_as) < (select place.created_at, place.shown_as from place)
    )
  order by r.created_at desc, r.shown_as desc
  limit 21;
$$;

create function private.reaction_picture(p_ref uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.avatar_path
  from public.reactions r
  join public.profiles p on p.id = r.user_id
  where r.shown_as = p_ref
    and (select auth.uid()) is not null
    and private.can_read_work(r.work_id);
$$;

revoke all on function private.work_reactions(uuid, public.reaction_kind, uuid[]),
  private.reaction_picture(uuid) from public, anon, authenticated;
grant execute on function private.work_reactions(uuid, public.reaction_kind, uuid[]),
  private.reaction_picture(uuid) to authenticated;

-- Public wrappers (SECURITY INVOKER; ADR-020/021).
create function public.work_reactions(
  p_work_id uuid, p_kind public.reaction_kind default null, p_after uuid[] default null
)
returns table (ref uuid, display_name text, has_picture boolean, kind public.reaction_kind)
language sql stable security invoker set search_path = ''
as $$ select * from private.work_reactions(p_work_id, p_kind, p_after); $$;

create function public.reaction_picture(p_ref uuid)
returns text language sql stable security invoker set search_path = ''
as $$ select private.reaction_picture(p_ref); $$;

revoke all on function public.work_reactions(uuid, public.reaction_kind, uuid[]),
  public.reaction_picture(uuid) from public, anon, authenticated;
grant execute on function public.work_reactions(uuid, public.reaction_kind, uuid[]),
  public.reaction_picture(uuid) to authenticated;
