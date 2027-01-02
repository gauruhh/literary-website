-- Migration 21 · Notices in the reader's account, and the email queue (owner, 2026-12-28; design
-- docs/plans/four-batches-design.md, sections 1 to 3). Prepared for the owner's review; applied only
-- by the owner, after migrations 17 to 20 and a pre-migration Backup.
--
-- Two things that later migrations use:
--   1. public.notifications: one row per notice. It points to what it is about and copies no text
--      and no name. The notice of a reply disappears with the reply (foreign key).
--   2. private.outbox: one row per email. The site's own server collects what is due with the
--      SERVER KEY, sends it, and reports back. No address of a reader is stored here: it is read
--      when the email is collected.
--
-- The server key: the site has no service-role key and gets none. It has a random value of its own
-- (SITE_SERVER_KEY) and sends it in the header x-site-key; this database keeps only its SHA-256
-- (private.set_server_key, run once by the owner in the SQL Editor). Without a key set, or with
-- another one, every such function refuses.
--
-- NO EXISTING ROW IS CHANGED: readers get the new preference with its default, and no earlier
-- reply produces a notice or an email.
--
-- Forward-only. Recovery: drop the trigger comments_notify, then the new objects.

-- ── 1. The site's own server ──────────────────────────────────────────────────────────────
create table private.site_settings (
  id boolean primary key default true check (id),
  server_key_sha256 bytea check (octet_length(server_key_sha256) = 32),
  -- The clean-up of migration 26 only counts until the owner switches it on.
  retention_enabled boolean not null default false
);
insert into private.site_settings (id) values (true);
alter table private.site_settings enable row level security;
revoke all on private.site_settings from public, anon, authenticated;

create function private.set_server_key(p_key text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then
    raise exception 'The server key is 64 hexadecimal characters (openssl rand -hex 32).'
      using errcode = '22023';
  end if;
  update private.site_settings set server_key_sha256 = extensions.digest(p_key, 'sha256');
end;
$$;

-- Whether this request comes from the site's own server.
create function private.is_server()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.server_key_sha256 = extensions.digest(
        nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-site-key', 'sha256')
     from private.site_settings s),
    false);
$$;

create function private.require_server()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.is_server() then
    raise exception 'Not available.' using errcode = '42501';
  end if;
end;
$$;

-- ── 2. The preference, and the way out of an email without signing in ─────────────────────
alter table public.profile_settings
  add column reply_emails boolean not null default true;
grant update (reply_emails) on public.profile_settings to authenticated;

-- One unguessable number per reader, for the unsubscribe link in reply emails. It can do nothing
-- else, and nobody can read it but the email queue.
create table private.mail_tokens (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  token uuid not null unique default gen_random_uuid()
);
alter table private.mail_tokens enable row level security;
revoke all on private.mail_tokens from public, anon, authenticated;

create function private.stop_reply_emails(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profile_settings s set reply_emails = false
  from private.mail_tokens t
  where t.token = p_token and s.user_id = t.user_id;
  return found;
end;
$$;

-- ── 3. Notices ────────────────────────────────────────────────────────────────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in (
    'reply', 'policy', 'decision', 'decision_changed', 'decision_over', 'appeal_answered',
    'report_reviewed', 'support_reply', 'support_status')),
  -- A reply: gone with it.
  comment_id uuid references public.comments (id) on delete cascade,
  -- Everything else: plain facts for the wording (a level, an end, a reference); never a text, a
  -- name or another reader.
  detail jsonb not null default '{}'::jsonb check (pg_column_size(detail) < 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  emailed_at timestamptz,
  constraint notifications_reply_check check ((kind = 'reply') = (comment_id is not null)),
  -- A reply is told once.
  constraint notifications_reply_once unique (user_id, comment_id)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_comment_idx on public.notifications (comment_id);
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
create policy "notifications: own" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

-- Whether another reader may read a work now: the rule of can_read_work for a given account (the
-- email queue has no signed-in caller). Administrators included.
create function private.reader_can_read(p_user_id uuid, p_work_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.works w
    where w.id = p_work_id and w.status = 'published' and w.deleted_at is null
      and w.published_at <= now()
      and (
        w.access_level = 'public'
        or exists (select 1 from public.user_roles r where r.user_id = p_user_id and r.role = 'admin')
        or exists (
          select 1 from private.work_access_grants g
          join private.work_access_keys k on k.work_id = g.work_id
          join auth.users u on u.id = g.user_id
          where g.work_id = w.id and g.user_id = p_user_id and g.key_version = k.key_version
            and k.key_hash is not null and u.email_confirmed_at is not null)
      )
  );
$$;

-- Whether the notice of a reply may be shown: the reply is public now and the recipient may read
-- the work now. Hidden, restored, a key withdrawn: decided at every reading.
create function private.reply_shown(p_user_id uuid, p_comment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.comments c
    where c.id = p_comment_id and c.status = 'approved'
      and private.reader_can_read(p_user_id, c.work_id));
$$;

-- The caller's own notices of the last 90 days, newest first. `p_before`: the last one of the page
-- before. The words are the site's; a reply gives the name of who wrote it, and the work.
create function private.my_notifications(p_before uuid, p_limit integer)
returns table (
  id uuid, kind text, created_at timestamptz, unread boolean, detail jsonb,
  comment_id uuid, reader text, work_slug text, work_title text, work_kind public.work_kind,
  work_lang public.content_lang
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.kind, n.created_at, n.read_at is null, n.detail,
         c.id, p.display_name, w.slug, w.title, w.kind, w.lang
  from public.notifications n
  left join public.comments c on c.id = n.comment_id
  left join public.profiles p on p.id = c.user_id
  left join public.works w on w.id = c.work_id
  where n.user_id = (select auth.uid())
    and n.created_at > now() - interval '90 days'
    and (n.comment_id is null or private.reply_shown(n.user_id, n.comment_id))
    and (p_before is null or (n.created_at, n.id) < (
      select b.created_at, b.id from public.notifications b
      where b.id = p_before and b.user_id = (select auth.uid())))
  order by n.created_at desc, n.id desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50);
$$;

create function private.unread_notifications()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.notifications n
  where n.user_id = (select auth.uid()) and n.read_at is null
    and n.created_at > now() - interval '90 days'
    and (n.comment_id is null or private.reply_shown(n.user_id, n.comment_id));
$$;

-- Marks the given notices, or all, as read (or one as unread again).
create function private.mark_notifications(p_ids uuid[], p_read boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications n set read_at = case when p_read then now() end
  where n.user_id = (select auth.uid()) and (p_ids is null or n.id = any (p_ids))
    and (n.read_at is null) = p_read;
$$;

-- ── 4. The email queue ────────────────────────────────────────────────────────────────────
create table private.outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind ~ '^[a-z_]{3,40}$'),
  -- A reader: the address is read from the account when the email is collected.
  user_id uuid references public.profiles (id) on delete cascade,
  -- A guest of Help & Support: there is no account to read it from. Neither: the author, whose
  -- address is in the server's settings only.
  address text check (address is null or char_length(address) between 3 and 254),
  locale text check (locale in ('ne', 'en')),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  due_at timestamptz not null default now(),
  attempts integer not null default 0,
  claim uuid,
  claimed_until timestamptz,
  -- The replies the last attempt named.
  covers uuid[],
  done_at timestamptz,
  outcome text check (outcome in ('sent', 'nothing', 'failed', 'expired')),
  constraint outbox_one_recipient check (user_id is null or address is null),
  constraint outbox_done_check check ((done_at is null) = (outcome is null))
);
create index outbox_due_idx on private.outbox (due_at) where done_at is null;
create index outbox_user_idx on private.outbox (user_id);
-- At most one waiting email about replies per reader: later replies join it.
create unique index outbox_replies_idx on private.outbox (user_id)
  where kind = 'replies' and done_at is null and claim is null;
alter table private.outbox enable row level security;
revoke all on private.outbox from public, anon, authenticated;

-- A finished row says that there was an email, not to which address or what about.
create function private.outbox_done()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.done_at is not null then
    new.address := null;
    new.detail := '{}'::jsonb;
    new.covers := null;
    new.claimed_until := null;
  end if;
  return new;
end;
$$;
create trigger outbox_done before update on private.outbox
  for each row execute function private.outbox_done();

-- A notice for a reader; with `p_mail`, also an email that is due at once.
create function private.notify(p_user_id uuid, p_kind text, p_detail jsonb, p_mail boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, kind, detail)
  values (p_user_id, p_kind, coalesce(p_detail, '{}'::jsonb));
  if p_mail then
    insert into private.outbox (kind, user_id, detail)
    values (p_kind, p_user_id, coalesce(p_detail, '{}'::jsonb));
  end if;
end;
$$;

-- A public reply tells the author of the comment, never oneself. The email waits five minutes, so
-- that several replies become one.
create function private.comments_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_to uuid;
begin
  if new.parent_id is null or new.status <> 'approved' then
    return null;
  end if;
  select c.user_id into v_to from public.comments c where c.id = new.parent_id;
  if v_to is null or v_to = new.user_id then
    return null;
  end if;
  insert into public.notifications (user_id, kind, comment_id) values (v_to, 'reply', new.id)
  on conflict do nothing;
  if exists (select 1 from public.profile_settings s where s.user_id = v_to and s.reply_emails) then
    insert into private.outbox (kind, user_id, due_at)
    values ('replies', v_to, now() + interval '5 minutes')
    on conflict (user_id) where kind = 'replies' and done_at is null and claim is null do nothing;
  end if;
  return null;
end;
$$;
create trigger comments_notify after insert on public.comments
  for each row execute function private.comments_notify();

-- What an email needs beyond its row; later migrations add to it.
create function private.mail_detail(p_kind text, p_user_id uuid, p_detail jsonb)
returns jsonb
language sql
volatile
security definer
set search_path = ''
as $$ select p_detail; $$;

-- Collects what is due, for the site's server; with `p_only`, one certain email. Each row is lent for five minutes to one caller
-- (skip locked), so two runs at the same moment never send the same email. After six attempts, or
-- three days (a restored backup must not write to people again), a row is given up.
create function private.claim_mail(p_limit integer, p_only uuid)
returns table (
  id uuid, claim uuid, kind text, address text, locale text, detail jsonb, token uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  o private.outbox;
  v_address text;
  v_locale text;
  v_detail jsonb;
  v_covers uuid[];
  v_token uuid;
  v_claim uuid;
begin
  perform private.require_server();
  update private.outbox x set done_at = now(),
         outcome = case when x.created_at <= now() - interval '3 days' then 'expired' else 'failed' end
  where x.done_at is null and coalesce(x.claimed_until, '-infinity') < now()
    and (x.created_at <= now() - interval '3 days' or x.attempts >= 6);

  for o in
    select * from private.outbox x
    where x.done_at is null and x.due_at <= now() and coalesce(x.claimed_until, '-infinity') < now()
      and (p_only is null or x.id = p_only)
    order by (x.kind in ('replies', 'policy')), x.due_at
    limit least(greatest(coalesce(p_limit, 20), 1), 100)
    for update skip locked
  loop
    v_address := o.address; v_locale := o.locale; v_detail := o.detail; v_covers := null; v_token := null;
    if o.user_id is not null then
      select u.email, s.preferred_locale into v_address, v_locale
      from auth.users u join public.profile_settings s on s.user_id = u.id
      where u.id = o.user_id and u.email_confirmed_at is not null;
      if v_address is null then
        update private.outbox x set done_at = now(), outcome = 'nothing' where x.id = o.id;
        continue;
      end if;
    end if;
    if o.kind = 'replies' then
      select jsonb_build_object('replies', jsonb_agg(jsonb_build_object(
               'reader', q.display_name, 'title', q.title, 'slug', q.slug, 'comment', q.comment_id)
               order by q.created_at)),
             array_agg(q.id)
      into v_detail, v_covers
      from (
        select n.id, n.created_at, n.comment_id, p.display_name, w.title, w.slug
        from public.notifications n
        join public.comments c on c.id = n.comment_id
        join public.profiles p on p.id = c.user_id
        join public.works w on w.id = c.work_id
        join public.profile_settings s on s.user_id = n.user_id
        where n.user_id = o.user_id and n.read_at is null and n.emailed_at is null
          and s.reply_emails and c.user_id <> n.user_id and n.created_at > now() - interval '3 days'
          and private.reply_shown(n.user_id, n.comment_id)
        order by n.created_at limit 50
      ) q;
      if v_covers is null then
        update private.outbox x set done_at = now(), outcome = 'nothing' where x.id = o.id;
        continue;
      end if;
      insert into private.mail_tokens (user_id) values (o.user_id) on conflict do nothing;
      select t.token into v_token from private.mail_tokens t where t.user_id = o.user_id;
    else
      v_detail := private.mail_detail(o.kind, o.user_id, o.detail);
    end if;
    v_claim := gen_random_uuid();
    update private.outbox x
    set attempts = x.attempts + 1, claim = v_claim, claimed_until = now() + interval '5 minutes',
        covers = v_covers
    where x.id = o.id;
    id := o.id; claim := v_claim; kind := o.kind; address := v_address;
    locale := coalesce(v_locale, 'ne'); detail := v_detail; token := v_token;
    return next;
  end loop;
end;
$$;

-- What became of one: accepted by the provider, refused for good, or to be tried again after 1, 5,
-- 30, 120 and 720 minutes. Only whoever holds the current claim can say so.
create function private.finish_mail(p_id uuid, p_claim uuid, p_result text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o private.outbox;
begin
  perform private.require_server();
  select * into o from private.outbox x
  where x.id = p_id and x.claim = p_claim and x.done_at is null for update;
  if not found then
    return;
  end if;
  if p_result = 'sent' then
    update private.outbox x set done_at = now(), outcome = 'sent', claimed_until = null
    where x.id = o.id;
    update public.notifications n set emailed_at = now() where n.id = any (o.covers);
  elsif p_result = 'refused' or o.attempts >= 6 then
    update private.outbox x set done_at = now(), outcome = 'failed', claimed_until = null
    where x.id = o.id;
  else
    update private.outbox x
    set claimed_until = null,
        due_at = now() + (array[1, 5, 30, 120, 720])[o.attempts] * interval '1 minute'
    where x.id = o.id;
  end if;
end;
$$;

-- ── 5. Privileges and wrappers ────────────────────────────────────────────────────────────
revoke all on function
  private.set_server_key(text), private.is_server(), private.require_server(),
  private.stop_reply_emails(uuid), private.reader_can_read(uuid, uuid),
  private.reply_shown(uuid, uuid), private.my_notifications(uuid, integer),
  private.unread_notifications(), private.mark_notifications(uuid[], boolean),
  private.notify(uuid, text, jsonb, boolean), private.comments_notify(),
  private.outbox_done(), private.mail_detail(text, uuid, jsonb),
  private.claim_mail(integer, uuid), private.finish_mail(uuid, uuid, text)
from public, anon, authenticated;
grant execute on function private.my_notifications(uuid, integer), private.unread_notifications(),
  private.mark_notifications(uuid[], boolean) to authenticated;
grant execute on function private.is_server(), private.require_server(),
  private.stop_reply_emails(uuid), private.claim_mail(integer, uuid),
  private.finish_mail(uuid, uuid, text) to anon, authenticated;

create function public.my_notifications(p_before uuid default null, p_limit integer default 30)
returns table (
  id uuid, kind text, created_at timestamptz, unread boolean, detail jsonb,
  comment_id uuid, reader text, work_slug text, work_title text, work_kind public.work_kind,
  work_lang public.content_lang
)
language sql stable security invoker set search_path = ''
as $$ select * from private.my_notifications(p_before, p_limit); $$;
create function public.unread_notifications()
returns integer language sql stable security invoker set search_path = ''
as $$ select private.unread_notifications(); $$;
create function public.mark_notifications(p_ids uuid[] default null, p_read boolean default true)
returns void language sql security invoker set search_path = ''
as $$ select private.mark_notifications(p_ids, p_read); $$;
create function public.stop_reply_emails(p_token uuid)
returns boolean language sql security invoker set search_path = ''
as $$ select private.stop_reply_emails(p_token); $$;
create function public.claim_mail(p_limit integer default 20, p_only uuid default null)
returns table (
  id uuid, claim uuid, kind text, address text, locale text, detail jsonb, token uuid
)
language sql security invoker set search_path = ''
as $$ select * from private.claim_mail(p_limit, p_only); $$;
create function public.finish_mail(p_id uuid, p_claim uuid, p_result text)
returns void language sql security invoker set search_path = ''
as $$ select private.finish_mail(p_id, p_claim, p_result); $$;

revoke all on function
  public.my_notifications(uuid, integer), public.unread_notifications(),
  public.mark_notifications(uuid[], boolean), public.stop_reply_emails(uuid),
  public.claim_mail(integer, uuid), public.finish_mail(uuid, uuid, text)
from public, anon, authenticated;
grant execute on function public.my_notifications(uuid, integer), public.unread_notifications(),
  public.mark_notifications(uuid[], boolean) to authenticated;
grant execute on function public.stop_reply_emails(uuid), public.claim_mail(integer, uuid),
  public.finish_mail(uuid, uuid, text) to anon, authenticated;
