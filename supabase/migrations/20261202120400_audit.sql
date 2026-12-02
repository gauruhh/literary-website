-- Phase 2 · 5/7 · Audit log: append-only record of administrative and moderation actions.
-- Written only by SECURITY DEFINER triggers; the administrator can read it; nobody can
-- update or delete it through the Data API.

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
-- actor_id is deliberately not a foreign key: the record must outlive deleted accounts.
create index audit_log_created_at_idx on public.audit_log (created_at desc);
create index audit_log_entity_idx on public.audit_log (entity, entity_id);
create index audit_log_actor_id_idx on public.audit_log (actor_id);

create function private.audit(p_action text, p_entity text, p_entity_id uuid, p_meta jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (actor_id, action, entity, entity_id, meta)
  values ((select auth.uid()), p_action, p_entity, p_entity_id, coalesce(p_meta, '{}'::jsonb));
$$;

create function private.audit_works()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.audit('work.created', 'works', new.id, jsonb_build_object('slug', new.slug));
  elsif tg_op = 'DELETE' then
    perform private.audit('work.purged', 'works', old.id, jsonb_build_object('slug', old.slug));
  else
    if new.status is distinct from old.status then
      perform private.audit('work.status', 'works', new.id,
        jsonb_build_object('from', old.status, 'to', new.status, 'version', new.published_version));
    elsif new.published_version is distinct from old.published_version then
      perform private.audit('work.republished', 'works', new.id,
        jsonb_build_object('version', new.published_version));
    end if;
    if new.deleted_at is distinct from old.deleted_at then
      perform private.audit(
        case when new.deleted_at is null then 'work.restored' else 'work.deleted' end,
        'works', new.id, '{}'::jsonb);
    end if;
  end if;
  return null;
end;
$$;

create function private.audit_user_roles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.audit(
    'role.' || lower(tg_op), 'user_roles',
    coalesce(new.user_id, old.user_id),
    jsonb_build_object('from', case when tg_op <> 'INSERT' then old.role end,
                       'to', case when tg_op <> 'DELETE' then new.role end));
  return null;
end;
$$;

create function private.audit_comment_moderation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    perform private.audit('comment.moderated', 'comments', new.id,
      jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return null;
end;
$$;

revoke all on function private.audit(text, text, uuid, jsonb), private.audit_works(),
  private.audit_user_roles(), private.audit_comment_moderation() from public, anon, authenticated;

create trigger works_audit after insert or update or delete on public.works
  for each row execute function private.audit_works();
create trigger user_roles_audit after insert or update or delete on public.user_roles
  for each row execute function private.audit_user_roles();
create trigger comments_moderation_audit after update of status on public.comments
  for each row execute function private.audit_comment_moderation();

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
create policy "audit_log: admin reads" on public.audit_log for select to authenticated
  using ((select private.is_admin_aal2()));
