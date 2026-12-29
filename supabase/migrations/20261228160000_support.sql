-- Migration 25 · Help & Support: requests, conversations, pictures and limits (owner, 2026-12-28;
-- design docs/plans/four-batches-design.md, section 6). Prepared for the owner's review; applied
-- only by the owner, after migration 24.
--
--   * Everything is in the private schema and reached only through the functions below. A signed-in
--     reader reaches their own requests; a guest reaches one request with the key from an email,
--     and only through the site's own server; the administrator reaches all of them.
--   * The reference (GAU-2026-00125) is for talking about a request. It opens nothing.
--   * A guest's key is 32 random bytes. Only its SHA-256 is kept. Every email brings a new one.
--   * Pictures lie in a private bucket. The server may move a file only with a ticket for that one
--     file, which ends after two minutes; there is no other way in.
--   * A guest's address is kept with the request, because the answer goes there. For a reader it is
--     read from the account. The network a request came from is kept for an hour as a keyed
--     fingerprint, never as an address and never with the request.
--   * A request without news is pointed out to the author after 30, 60 and 90 days (2026-12-29). It
--     is never closed because of that; only the author closes one that was not resolved.
--
-- Forward-only. Recovery: drop the new objects and the four storage policies; the bucket must be
-- emptied through the Storage API first.

-- ── 1. Tables ─────────────────────────────────────────────────────────────────────────────
create table private.support_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique check (ref ~ '^GAU-[0-9]{4}-[0-9]{5,}$'),
  -- A deleted account leaves its requests without a sender (closed at the same moment).
  user_id uuid references public.profiles (id) on delete set null,
  guest_email text check (char_length(guest_email) between 3 and 254),
  locale text not null check (locale in ('ne', 'en')),
  category text not null check (category in (
    'account', 'reading', 'technical', 'comments', 'privacy', 'concern', 'appeal', 'copyright',
    'feedback', 'other')),
  priority text not null check (priority in ('urgent', 'high', 'normal', 'low')),
  status text not null default 'submitted' check (status in (
    'submitted', 'review', 'waiting', 'resolved', 'closed')),
  -- The words of the first message, to notice the same request sent twice.
  words bytea not null,
  created_at timestamptz not null default now(),
  -- The last message or change.
  last_at timestamptz not null default now(),
  -- The 14 days for writing back are counted from here; empty again when it is reopened.
  resolved_at timestamptz,
  -- Closed by the author or with its account. One that closed by itself has no entry here:
  -- private.support_closed_at() knows both, and the 12 months are counted from that.
  closed_at timestamptz,
  -- When the author last looked at a request that had gone quiet (section 3).
  reviewed_at timestamptz,
  -- A guest's request that first has to be confirmed through the emailed link.
  confirmed_at timestamptz,
  -- Put out of sight by its reader; the record stays.
  hidden_at timestamptz,
  constraint support_requests_resolved_check
    check ((status in ('resolved', 'closed')) = (resolved_at is not null)),
  constraint support_requests_closed_check check ((status = 'closed') = (closed_at is not null)),
  constraint support_requests_sender_check check (user_id is null or guest_email is null)
);
create index support_requests_user_idx on private.support_requests (user_id, last_at desc);
create index support_requests_open_idx on private.support_requests (last_at)
  where status not in ('resolved', 'closed');
create index support_requests_created_idx on private.support_requests (created_at);

create table private.support_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references private.support_requests (id) on delete cascade,
  from_author boolean not null,
  body text not null check (char_length(btrim(body)) >= 1 and private.is_clean_text(body, 5000)),
  created_at timestamptz not null default now()
);
create index support_messages_request_idx on private.support_messages (request_id, created_at);

create table private.support_files (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references private.support_requests (id) on delete cascade,
  message_id uuid not null references private.support_messages (id) on delete cascade,
  -- Drawn anew by the site before it gets here, always as WebP.
  path text not null unique default 'requests/' || gen_random_uuid() || '.webp',
  bytes integer not null check (bytes between 1 and 5242880),
  width integer not null check (width between 1 and 10000),
  height integer not null check (height between 1 and 10000),
  created_at timestamptz not null default now(),
  stored_at timestamptz
);
create index support_files_request_idx on private.support_files (request_id);
create index support_files_message_idx on private.support_files (message_id);

create table private.support_keys (
  sha256 bytea primary key check (octet_length(sha256) = 32),
  request_id uuid not null references private.support_requests (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index support_keys_request_idx on private.support_keys (request_id);

-- Counts for the limits, for an hour; the key is a fingerprint.
create table private.support_events (
  key bytea not null,
  created_at timestamptz not null default now()
);
create index support_events_key_idx on private.support_events (key, created_at);

create table private.support_numbers (
  year integer primary key,
  last integer not null
);

-- One file, one purpose, two minutes.
create table private.file_tickets (
  path text not null,
  purpose text not null check (purpose in ('write', 'read', 'delete')),
  until timestamptz not null,
  primary key (path, purpose)
);
-- Files whose record is gone; the regular job deletes them through the Storage API.
create table private.file_removals (
  path text primary key,
  created_at timestamptz not null default now(),
  attempts integer not null default 0
);

alter table private.support_requests enable row level security;
alter table private.support_messages enable row level security;
alter table private.support_files enable row level security;
alter table private.support_keys enable row level security;
alter table private.support_events enable row level security;
alter table private.support_numbers enable row level security;
alter table private.file_tickets enable row level security;
alter table private.file_removals enable row level security;
revoke all on private.support_requests, private.support_messages, private.support_files,
  private.support_keys, private.support_events, private.support_numbers, private.file_tickets,
  private.file_removals from public, anon, authenticated;

create function private.support_files_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.file_removals (path) values (old.path) on conflict do nothing;
  return null;
end;
$$;
create trigger support_files_removed after delete on private.support_files
  for each row execute function private.support_files_removed();

-- ── 2. The private bucket ─────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support', 'support', false, 5242880, array['image/webp'])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create function private.has_ticket(p_path text, p_purposes text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.file_tickets t
    where t.path = p_path and t.purpose = any (p_purposes) and t.until > now());
$$;
create policy "storage: a support picture with a ticket, reading" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'support' and private.has_ticket(name, array['read', 'write', 'delete']));
create policy "storage: a support picture with a ticket, storing" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'support' and private.has_ticket(name, array['write']));
create policy "storage: a support picture with a ticket, deleting" on storage.objects
  for delete to anon, authenticated
  using (bucket_id = 'support' and private.has_ticket(name, array['delete']));

create function private.give_ticket(p_path text, p_purpose text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.file_tickets t where t.until <= now();
  insert into private.file_tickets (path, purpose, until) values (p_path, p_purpose, now() + interval '2 minutes')
  on conflict (path, purpose) do update set until = excluded.until;
$$;

-- ── 3. Small rules ────────────────────────────────────────────────────────────────────────
-- A resolved request closes itself after 14 days; nothing has to run for it.
create function private.support_status(r private.support_requests)
returns text
language sql
stable
set search_path = ''
as $$
  select case when r.status = 'resolved' and r.resolved_at <= now() - interval '14 days'
              then 'closed' else r.status end;
$$;

-- The final closure, or null while the request can still go on (owner, 2026-12-29).
create function private.support_closed_at(r private.support_requests)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case when r.status = 'closed' then r.closed_at
              when private.support_status(r) = 'closed' then r.resolved_at + interval '14 days' end;
$$;

-- Requests that went quiet (owner, 2026-12-29). Full days without a message or a change of status:
-- from 30 a reminder, from 60 a review, from 90 a decision whether to close. Looking at one puts it
-- away until the next step; after 90 days the decision comes back every 30 days. This only marks a
-- request for the author. Nothing closes, emails or deletes because of it.
create function private.support_quiet_days(r private.support_requests)
returns integer
language sql
stable
set search_path = ''
as $$
  select case when r.status in ('resolved', 'closed') or r.confirmed_at is null then 0
              else greatest(0, floor(extract(epoch from now() - r.last_at) / 86400))::integer end;
$$;
create function private.support_quiet(r private.support_requests)
returns integer
language sql
stable
set search_path = ''
as $$
  select case
    when r.reviewed_at >= r.last_at + (d / 30) * interval '30 days' then 0
    else least(d / 30, 3) * 30 end
  from private.support_quiet_days(r) d;
$$;

-- Privacy, legal matters, disputes and appeals: never closed as one of many.
create function private.support_individual(r private.support_requests)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select r.category in ('privacy', 'concern', 'appeal', 'copyright') or exists (
    select 1 from public.appeals a where a.user_id = r.user_id and a.outcome is null);
$$;

-- A first suggestion for the author, who can change it. Readers never see or choose it. The words
-- are only a hint: a miss leaves a request in its ordinary place, it is never lost.
create function private.support_priority(p_category text, p_body text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_category = 'concern' then 'urgent'
    when p_category in ('account', 'privacy')
      and p_body ~* '(hack|stolen|compromis|someone else|ह्याक|चोरी|अरू कसैले|अरु कसैले)' then 'urgent'
    when p_category in ('comments', 'other', 'privacy')
      and p_body ~* '(threat|kill|suicid|my (home )?address|phone number|धम्की|आत्महत्या|मेरो ठेगाना|फोन नम्बर)' then 'urgent'
    when p_category in ('account', 'privacy', 'appeal', 'copyright') then 'high'
    when p_category = 'feedback' then 'low'
    else 'normal' end;
$$;

create function private.support_words(p_body text)
returns bytea
language sql
immutable
set search_path = ''
as $$ select extensions.digest(lower(regexp_replace(btrim(p_body), '\s+', ' ', 'g')), 'sha256'); $$;

create function private.new_support_key(p_request_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into private.support_keys (sha256, request_id, expires_at)
  select extensions.digest(v_key, 'sha256'), r.id,
         -- Until the reopening time is over, or 30 days while it is open.
         case when r.resolved_at is not null then r.resolved_at + interval '14 days'
              else now() + interval '30 days' end
  from private.support_requests r where r.id = p_request_id;
  -- The newest five: an earlier email still works for somebody who answers from it.
  delete from private.support_keys k where k.request_id = p_request_id and k.sha256 not in (
    select x.sha256 from private.support_keys x where x.request_id = p_request_id
    order by x.created_at desc, x.expires_at desc, (x.sha256 = extensions.digest(v_key, 'sha256')) desc limit 5);
  return v_key;
end;
$$;

-- As in migration 24, with the reference and, for a guest, a new key: made when the email is
-- collected, so no usable key is ever stored.
create or replace function private.mail_detail(p_kind text, p_user_id uuid, p_detail jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_request private.support_requests;
begin
  if p_kind in ('decision', 'decision_changed', 'decision_over', 'appeal_answered') then
    return p_detail || coalesce((
      select jsonb_strip_nulls(jsonb_build_object('reason', d.reason, 'answer', a.answer))
      from public.account_decisions d left join public.appeals a on a.decision_id = d.id
      where d.id = (p_detail ->> 'id')::uuid and d.user_id = p_user_id), '{}'::jsonb);
  elsif p_kind like 'support\_%' and p_user_id is null then
    select * into v_request from private.support_requests r where r.id = (p_detail ->> 'id')::uuid;
    if v_request.guest_email is null then
      return p_detail;
    end if;
    return p_detail || jsonb_build_object('key', private.new_support_key(v_request.id));
  end if;
  return p_detail;
end;
$$;

-- Which request a caller may use: the reader's own, or the one a guest's key opens. Opening an
-- unconfirmed request with its key confirms it.
create function private.support_find(p_id uuid, p_key text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_key is not null then
    perform private.require_server();
    select k.request_id into v_id from private.support_keys k
    join private.support_requests r on r.id = k.request_id
    where p_key ~ '^[0-9a-f]{64}$' and k.sha256 = extensions.digest(p_key, 'sha256')
      and k.expires_at > now() and r.guest_email is not null
      and private.support_status(r) <> 'closed';
    update private.support_requests r set confirmed_at = now(), last_at = now()
    where r.id = v_id and r.confirmed_at is null;
    if found then
      insert into private.outbox (kind, detail)
      select 'author_support', jsonb_build_object('ref', r.ref, 'priority', r.priority, 'category', r.category)
      from private.support_requests r where r.id = v_id;
    end if;
  else
    select r.id into v_id from private.support_requests r
    where r.id = p_id and r.user_id = auth.uid();
  end if;
  return v_id;
end;
$$;

-- What a reader or guest sees of a request. No priority, no address.
create function private.support_shape(p_id uuid, p_full boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'ref', r.ref, 'category', r.category, 'status', private.support_status(r),
    'created', r.created_at, 'last', r.last_at, 'hidden', r.hidden_at is not null,
    'reopen_until', case when private.support_status(r) = 'resolved' then r.resolved_at + interval '14 days' end)
    || case when p_full then jsonb_build_object('messages', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'author', m.from_author, 'body', m.body, 'at', m.created_at,
        'files', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'width', f.width, 'height', f.height)
                    order by f.created_at, f.id), '[]'::jsonb)
                  from private.support_files f where f.message_id = m.id and f.stored_at is not null))
        order by m.created_at, m.from_author, m.id), '[]'::jsonb)
      from private.support_messages m where m.request_id = r.id)) else '{}'::jsonb end
  from private.support_requests r where r.id = p_id;
$$;

-- Records the pictures of a message and gives a ticket for storing each.
create function private.support_take_files(p_request_id uuid, p_message_id uuid, p_files jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_files jsonb := '[]'::jsonb;
  v_file jsonb;
  v_row private.support_files;
begin
  if jsonb_typeof(coalesce(p_files, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_files, '[]'::jsonb))
        + (select count(*) from private.support_files f where f.request_id = p_request_id) > 3 then
    raise exception 'At most three pictures.' using errcode = '22023';
  end if;
  for v_file in select * from jsonb_array_elements(coalesce(p_files, '[]'::jsonb)) loop
    -- Only the site's server draws pictures anew, so only it may announce one.
    perform private.require_server();
    insert into private.support_files (request_id, message_id, bytes, width, height)
    values (p_request_id, p_message_id, (v_file ->> 'bytes')::integer, (v_file ->> 'width')::integer,
            (v_file ->> 'height')::integer)
    returning * into v_row;
    perform private.give_ticket(v_row.path, 'write');
    v_files := v_files || jsonb_build_object('id', v_row.id, 'path', v_row.path);
  end loop;
  return v_files;
end;
$$;

-- ── 4. A new request ──────────────────────────────────────────────────────────────────────
-- Answers {outcome, ref, id, mail, files}: outcome 'sent', 'confirm' (a guest has to open the
-- emailed link first), 'same' (sent already within ten minutes: that one's reference), or 'notice'
-- (this decision has its own appeal). Raises PT429 at a limit.
create function private.support_send(
  p_category text, p_body text, p_locale text, p_email text, p_network text, p_files jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_email text := lower(btrim(p_email));
  v_words bytea := private.support_words(p_body);
  v_network bytea;
  v_key bytea;
  v_year integer := extract(year from now() at time zone 'Australia/Sydney');
  v_number integer;
  v_hour integer;
  v_most integer;
  v_confirm boolean := false;
  v_same private.support_requests;
  r private.support_requests;
  v_message uuid;
  v_mail uuid;
begin
  if v_user is not null then
    if exists (select 1 from public.user_roles x where x.user_id = v_user) then
      raise exception 'The administrator answers requests.' using errcode = '42501';
    end if;
    v_email := null;
    v_key := extensions.digest('reader:' || v_user::text, 'sha256');
  else
    perform private.require_server();
    if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+$' then
      raise exception 'An address for the answer is needed.' using errcode = '23514';
    end if;
    v_key := extensions.digest('guest:' || v_email, 'sha256');
    if p_network is not null then
      v_network := extensions.digest('network:' || p_network, 'sha256');
    end if;
  end if;
  -- One request per sender at a time, so two presses meet each other.
  perform pg_advisory_xact_lock(hashtextextended('support:' || encode(v_key, 'hex'), 0));

  select * into v_same from private.support_requests x
  where x.words = v_words and x.category = p_category and x.created_at > now() - interval '10 minutes'
    and ((v_user is not null and x.user_id = v_user) or (v_user is null and x.guest_email = v_email))
  order by x.created_at desc limit 1;
  if found then
    return jsonb_build_object('outcome', 'same', 'ref', v_same.ref,
                              'id', case when v_user is not null then v_same.id end);
  end if;
  if p_category = 'appeal' and v_user is not null and exists (
    select 1 from public.account_decisions d left join public.appeals a on a.decision_id = d.id
    where d.user_id = v_user and d.over_how is distinct from 'reversed'
      and (a.decision_id is null or a.outcome is null)
      and (d.made_at > now() - interval '90 days' or private.restriction(v_user) is not null)) then
    return jsonb_build_object('outcome', 'notice');
  end if;

  delete from private.support_events e where e.created_at < now() - interval '1 hour';
  -- Five an hour for a reader, three for a guest's address; two more for safety and privacy, so
  -- that somebody in trouble is not turned away.
  v_most := case when v_user is not null then 5 else 3 end
          + case when p_category in ('concern', 'privacy') then 2 else 0 end;
  select count(*) into v_hour from private.support_events e where e.key = v_key;
  if v_hour >= v_most then
    raise exception 'Too many requests. Please wait a little.' using errcode = 'PT429';
  end if;
  if v_network is not null then
    -- Many people can share one network: more than three an hour from one are not refused, they are
    -- confirmed through the email first. Thirty an hour is no shared network any more.
    select count(*) into v_hour from private.support_events e where e.key = v_network;
    if v_hour >= 30 then
      raise exception 'Too many requests. Please wait a little.' using errcode = 'PT429';
    end if;
    v_confirm := v_hour >= 3;
    insert into private.support_events (key) values (v_network);
  end if;
  insert into private.support_events (key) values (v_key);

  insert into private.support_numbers as n (year, last) values (v_year, 1)
  on conflict (year) do update set last = n.last + 1 returning n.last into v_number;
  insert into private.support_requests
    (ref, user_id, guest_email, locale, category, priority, words, confirmed_at)
  values (format('GAU-%s-%s', v_year, lpad(v_number::text, greatest(5, length(v_number::text)), '0')),
          v_user, v_email, p_locale, p_category, private.support_priority(p_category, p_body), v_words,
          case when not v_confirm then now() end)
  returning * into r;
  insert into private.support_messages (request_id, from_author, body)
  values (r.id, false, p_body) returning id into v_message;

  insert into private.outbox (kind, user_id, address, locale, detail)
  values (case when v_confirm then 'support_confirm' else 'support_received' end, v_user, v_email,
          p_locale, jsonb_build_object('id', r.id, 'ref', r.ref))
  returning id into v_mail;
  if not v_confirm then
    insert into private.outbox (kind, detail) values ('author_support',
      jsonb_build_object('ref', r.ref, 'priority', r.priority, 'category', r.category));
  end if;
  return jsonb_build_object('outcome', case when v_confirm then 'confirm' else 'sent' end, 'ref', r.ref,
    -- A guest gets the number only: the way to the conversation is the email.
    'id', case when v_user is not null then r.id end, 'mail', v_mail,
    'files', private.support_take_files(r.id, v_message, p_files));
end;
$$;

-- The picture has arrived; from now on it is part of the message.
create function private.support_file_stored(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_server();
  update private.support_files f set stored_at = now()
  where f.id = p_id and f.stored_at is null and exists (
    select 1 from storage.objects o where o.bucket_id = 'support' and o.name = f.path);
end;
$$;

-- A ticket for one picture, for whoever may see the request.
create function private.support_file(p_id uuid, p_key text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
  v_request uuid;
begin
  perform private.require_server();
  select f.path, f.request_id into v_path, v_request
  from private.support_files f where f.id = p_id and f.stored_at is not null;
  if v_path is null or not (coalesce(private.is_admin_aal2(), false)
      or private.support_find(v_request, p_key) is not distinct from v_request) then
    return null;
  end if;
  perform private.give_ticket(v_path, 'read');
  return v_path;
end;
$$;

-- ── 5. Reading, answering, hiding ─────────────────────────────────────────────────────────
create function private.support_mine(p_full boolean)
returns setof jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.support_shape(r.id, p_full) from private.support_requests r
  where r.user_id = (select auth.uid()) order by r.last_at desc limit 200;
$$;

create function private.support_open(p_id uuid, p_key text)
returns jsonb
language sql
security definer
set search_path = ''
as $$ select private.support_shape(private.support_find(p_id, p_key), true); $$;

-- An answer by the reader or guest. On a resolved request it opens it again, for 14 days; a closed
-- one takes no more. The same words within ten minutes count once.
create function private.support_reply(p_id uuid, p_key text, p_body text, p_files jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := private.support_find(p_id, p_key);
  r private.support_requests;
  v_message uuid;
  v_new text;
begin
  if v_id is null then
    raise exception 'This request cannot be opened.' using errcode = '42501';
  end if;
  select * into r from private.support_requests x where x.id = v_id for update;
  if private.support_status(r) = 'closed' then
    raise exception 'This request is closed.' using errcode = 'PT409';
  end if;
  if exists (select 1 from private.support_messages m where m.request_id = v_id and not m.from_author
             and m.created_at > now() - interval '10 minutes'
             and private.support_words(m.body) = private.support_words(p_body)) then
    return jsonb_build_object('outcome', 'same', 'files', '[]'::jsonb);
  end if;
  if (select count(*) from private.support_messages m where m.request_id = v_id and not m.from_author
      and m.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many messages. Please wait a little.' using errcode = 'PT429';
  end if;
  insert into private.support_messages (request_id, from_author, body)
  values (v_id, false, p_body) returning id into v_message;
  v_new := case when r.status in ('waiting', 'resolved') then 'review' else r.status end;
  update private.support_requests x
  set status = v_new, resolved_at = null, last_at = now(), hidden_at = null where x.id = v_id;
  -- One waiting email to the author about a request at a time.
  if not exists (select 1 from private.outbox o where o.kind = 'author_support_reply' and o.done_at is null
                 and o.claim is null and o.detail ->> 'ref' = r.ref) then
    insert into private.outbox (kind, detail) values ('author_support_reply',
      jsonb_build_object('ref', r.ref, 'priority', r.priority, 'category', r.category,
                         'reopened', r.status = 'resolved'));
  end if;
  return jsonb_build_object('outcome', 'sent', 'files', private.support_take_files(v_id, v_message, p_files));
end;
$$;

create function private.support_hide(p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.support_requests r set hidden_at = case when p_hidden then now() end
  where r.id = p_id and r.user_id = auth.uid() and (not p_hidden or r.resolved_at is not null);
  if not found then
    raise exception 'Only a resolved request can be put away.' using errcode = '42501';
  end if;
end;
$$;

-- ── 6. The administrator ──────────────────────────────────────────────────────────────────
create function private.support_counts()
returns table (open integer, urgent integer, fresh integer, waiting integer,
               quiet30 integer, quiet60 integer, quiet90 integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return query
    select (count(*) filter (where x.mine))::integer,
           (count(*) filter (where x.mine and x.priority = 'urgent'))::integer,
           (count(*) filter (where x.status = 'submitted'))::integer,
           -- What the navigation shows: each request once, however many reasons it has.
           (count(*) filter (where x.mine or x.quiet > 0))::integer,
           (count(*) filter (where x.quiet = 30))::integer,
           (count(*) filter (where x.quiet = 60))::integer,
           (count(*) filter (where x.quiet = 90))::integer
    from (select r.status, r.priority, r.status in ('submitted', 'review') as mine,
                 private.support_quiet(r) as quiet
          from private.support_requests r
          where r.status not in ('resolved', 'closed') and r.confirmed_at is not null) x;
end;
$$;

create function private.support_case_shape(p_id uuid, p_full boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.support_shape(r.id, p_full) || jsonb_build_object(
    'priority', r.priority, 'user', r.user_id, 'reader', p.display_name, 'email', r.guest_email,
    'locale', r.locale, 'closed', private.support_closed_at(r),
    'quiet', private.support_quiet(r), 'quiet_days', private.support_quiet_days(r),
    'reviewed', case when r.reviewed_at >= r.last_at then r.reviewed_at end,
    'individual', private.support_individual(r),
    'first', (select left(m.body, 160) from private.support_messages m where m.request_id = r.id
              order by m.created_at, m.id limit 1))
  from private.support_requests r left join public.profiles p on p.id = r.user_id where r.id = p_id;
$$;

-- p_view: 'open' (what waits for the author first), 'waiting', 'quiet' (the quietest first), 'done',
-- 'all'. Urgent ones first. p_quiet: only those at this step (30, 60 or 90 days).
create function private.support_list(
  p_view text, p_category text, p_priority text, p_find text, p_page integer, p_quiet integer
)
returns setof jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return query
    select private.support_case_shape(r.id, false) from private.support_requests r
    where r.confirmed_at is not null
      and (p_category is null or r.category = p_category)
      and (p_priority is null or r.priority = p_priority)
      and (p_quiet is null or private.support_quiet(r) = p_quiet)
      and case
        -- A number finds a request wherever it is: "GAU-2026-00125", "2026-125" or "125".
        when nullif(btrim(p_find), '') is not null then
          r.ref = upper(btrim(p_find))
          or (btrim(p_find) ~ '^[0-9]{1,9}$' and split_part(r.ref, '-', 3)::bigint = btrim(p_find)::bigint)
        when p_view = 'waiting' then r.status = 'waiting'
        when p_view = 'quiet' then private.support_quiet(r) > 0
        when p_view = 'done' then r.status in ('resolved', 'closed')
        when p_view = 'all' then true
        else r.status in ('submitted', 'review') end
    order by case when p_view = 'quiet' then private.support_quiet(r) end desc nulls last,
             case when r.status in ('resolved', 'closed') then 9
                  else array_position(array['urgent', 'high', 'normal', 'low'], r.priority) end,
             case when r.status in ('resolved', 'closed') then null else r.last_at end,
             r.last_at desc
    limit 31 offset greatest(coalesce(p_page, 0), 0) * 30;
end;
$$;

create function private.support_case(p_ref text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  return (select private.support_case_shape(r.id, true) from private.support_requests r
          where r.ref = p_ref and r.confirmed_at is not null);
end;
$$;

-- Tells whoever asked: a reader on the site and by email, a guest by email.
create function private.support_tell(r private.support_requests, p_kind text, p_mail boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_detail jsonb := jsonb_build_object('id', r.id, 'ref', r.ref, 'status', r.status);
begin
  if r.user_id is not null then
    perform private.notify(r.user_id, p_kind, v_detail, p_mail);
  elsif r.guest_email is not null and p_mail then
    insert into private.outbox (kind, address, locale, detail) values (p_kind, r.guest_email, r.locale, v_detail);
  end if;
end;
$$;

create function private.support_answer(p_id uuid, p_body text, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r private.support_requests;
begin
  perform private.require_admin_aal2();
  if p_status not in ('review', 'waiting', 'resolved') then
    raise exception 'Unknown status.' using errcode = '22023';
  end if;
  select * into r from private.support_requests x where x.id = p_id for update;
  if not found or (r.user_id is null and r.guest_email is null) then
    raise exception 'Nobody can receive this answer any more.' using errcode = 'P0002';
  end if;
  -- Pressed twice: one answer.
  if exists (select 1 from private.support_messages m where m.request_id = p_id and m.from_author
             and m.body = p_body and m.created_at > now() - interval '1 minute') then
    return;
  end if;
  insert into private.support_messages (request_id, from_author, body) values (p_id, true, p_body);
  update private.support_requests x
  set status = p_status, last_at = now(), hidden_at = null,
      resolved_at = case when p_status = 'resolved' then now() end, closed_at = null
  where x.id = p_id returning * into r;
  perform private.support_tell(r, 'support_reply', true);
  perform private.audit('support.answered', 'support_requests', p_id, jsonb_build_object('status', p_status));
end;
$$;

create function private.support_change(p_id uuid, p_status text, p_priority text, p_category text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o private.support_requests;
  r private.support_requests;
  v_was text;
begin
  perform private.require_admin_aal2();
  select * into o from private.support_requests x where x.id = p_id for update;
  if not found then
    raise exception 'This request no longer exists.' using errcode = 'P0002';
  end if;
  -- As the author saw it: one that closed by itself is closed, although it still says 'resolved'.
  v_was := private.support_status(o);
  update private.support_requests x
  set priority = coalesce(p_priority, x.priority), category = coalesce(p_category, x.category)
  where x.id = p_id;
  if p_status is distinct from v_was and p_status is not null then
    update private.support_requests x
    set status = p_status,
        -- Resolved again: 14 new days. Closed: the time it was resolved stays.
        resolved_at = case p_status when 'resolved' then now() when 'closed' then coalesce(x.resolved_at, now()) end,
        closed_at = case p_status when 'closed' then now() end, last_at = now(), hidden_at = null
    where x.id = p_id returning * into r;
    perform private.support_tell(r, 'support_status', r.status in ('resolved', 'closed')
      or v_was in ('resolved', 'closed'));
  end if;
  perform private.audit('support.changed', 'support_requests', p_id, jsonb_strip_nulls(jsonb_build_object(
    'status', p_status, 'priority', p_priority, 'category', p_category)));
end;
$$;

-- A quiet request, after the author looked at it: it stays open, or, after 90 days, the author
-- decides to close it. Closing says 'resolved': the sender is told and has the usual 14 days to
-- write back. Refused when it is not quiet any more, so a message that has just come is not missed.
create function private.support_review(p_id uuid, p_close boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r private.support_requests;
  v_quiet integer;
begin
  perform private.require_admin_aal2();
  select * into r from private.support_requests x where x.id = p_id for update;
  v_quiet := private.support_quiet(r);
  if r.id is null or v_quiet = 0 or (p_close and v_quiet < 90) then
    raise exception 'This request is not waiting for a review.' using errcode = 'PT409';
  end if;
  update private.support_requests x set reviewed_at = now() where x.id = p_id;
  perform private.audit('support.reviewed', 'support_requests', p_id,
    jsonb_build_object('days', private.support_quiet_days(r), 'closed', p_close));
  if p_close then
    perform private.support_change(p_id, 'resolved', null, null);
  end if;
end;
$$;

-- ── 7. An account is deleted ──────────────────────────────────────────────────────────────
-- Its requests stay until their 12 months are over, closed and without the account. Whoever wants
-- them gone earlier can ask (privacy policy); private.support_delete does it.
create function private.support_sender_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.support_requests r
  set user_id = null, status = 'closed', resolved_at = coalesce(r.resolved_at, now()),
      closed_at = coalesce(private.support_closed_at(r), now()), last_at = now()
  where r.user_id = old.id;
  return old;
end;
$$;
create trigger profiles_support_gone before delete on public.profiles
  for each row execute function private.support_sender_gone();

create function private.support_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin_aal2();
  delete from private.support_requests r where r.id = p_id;
  if not found then
    raise exception 'This request no longer exists.' using errcode = 'P0002';
  end if;
  perform private.audit('support.deleted', 'support_requests', p_id, '{}'::jsonb);
end;
$$;

-- ── 8. Files whose record is gone (the regular job, with the server key) ──────────────────
create function private.claim_removals(p_limit integer)
returns setof text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
begin
  perform private.require_server();
  for v_path in
    update private.file_removals f set attempts = f.attempts + 1
    where f.path in (select x.path from private.file_removals x order by x.attempts, x.created_at
                     limit least(greatest(coalesce(p_limit, 20), 1), 100) for update skip locked)
    returning f.path
  loop
    perform private.give_ticket(v_path, 'delete');
    return next v_path;
  end loop;
end;
$$;
create function private.finish_removals()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform private.require_server();
  -- Only what is really gone from the storage.
  delete from private.file_removals f where f.attempts > 0 and not exists (
    select 1 from storage.objects o where o.bucket_id = 'support' and o.name = f.path);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ── 9. Privileges and wrappers ────────────────────────────────────────────────────────────
revoke all on function
  private.support_files_removed(), private.has_ticket(text, text[]), private.give_ticket(text, text),
  private.support_status(private.support_requests), private.support_closed_at(private.support_requests),
  private.support_quiet_days(private.support_requests), private.support_quiet(private.support_requests),
  private.support_individual(private.support_requests), private.support_priority(text, text),
  private.support_words(text), private.new_support_key(uuid), private.support_find(uuid, text),
  private.support_shape(uuid, boolean), private.support_take_files(uuid, uuid, jsonb),
  private.support_send(text, text, text, text, text, jsonb), private.support_file_stored(uuid),
  private.support_file(uuid, text), private.support_mine(boolean), private.support_open(uuid, text),
  private.support_reply(uuid, text, text, jsonb), private.support_hide(uuid, boolean),
  private.support_counts(), private.support_case_shape(uuid, boolean),
  private.support_list(text, text, text, text, integer, integer), private.support_case(text),
  private.support_tell(private.support_requests, text, boolean), private.support_answer(uuid, text, text),
  private.support_change(uuid, text, text, text), private.support_review(uuid, boolean),
  private.support_sender_gone(),
  private.support_delete(uuid), private.claim_removals(integer), private.finish_removals()
from public, anon, authenticated;
grant execute on function
  private.has_ticket(text, text[]), private.support_send(text, text, text, text, text, jsonb),
  private.support_file_stored(uuid), private.support_file(uuid, text), private.support_open(uuid, text),
  private.support_reply(uuid, text, text, jsonb), private.claim_removals(integer), private.finish_removals()
to anon, authenticated;
grant execute on function
  private.support_mine(boolean), private.support_hide(uuid, boolean), private.support_counts(),
  private.support_list(text, text, text, text, integer, integer), private.support_case(text),
  private.support_answer(uuid, text, text), private.support_change(uuid, text, text, text),
  private.support_review(uuid, boolean), private.support_delete(uuid)
to authenticated;

create function public.support_send(
  p_category text, p_body text, p_locale text, p_email text default null, p_network text default null,
  p_files jsonb default '[]'::jsonb
)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.support_send(p_category, p_body, p_locale, p_email, p_network, p_files); $$;
create function public.support_file_stored(p_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.support_file_stored(p_id); $$;
create function public.support_file(p_id uuid, p_key text default null)
returns text language sql security invoker set search_path = ''
as $$ select private.support_file(p_id, p_key); $$;
create function public.support_open(p_id uuid default null, p_key text default null)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.support_open(p_id, p_key); $$;
create function public.support_reply(
  p_body text, p_id uuid default null, p_key text default null, p_files jsonb default '[]'::jsonb
)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.support_reply(p_id, p_key, p_body, p_files); $$;
create function public.claim_removals(p_limit integer default 20)
returns setof text language sql security invoker set search_path = ''
as $$ select * from private.claim_removals(p_limit); $$;
create function public.finish_removals()
returns integer language sql security invoker set search_path = ''
as $$ select private.finish_removals(); $$;
create function public.support_mine(p_full boolean default false)
returns setof jsonb language sql stable security invoker set search_path = ''
as $$ select * from private.support_mine(p_full); $$;
create function public.support_hide(p_id uuid, p_hidden boolean)
returns void language sql security invoker set search_path = ''
as $$ select private.support_hide(p_id, p_hidden); $$;
create function public.support_counts()
returns table (open integer, urgent integer, fresh integer, waiting integer,
               quiet30 integer, quiet60 integer, quiet90 integer)
language sql stable security invoker set search_path = ''
as $$ select * from private.support_counts(); $$;
create function public.support_list(
  p_view text default 'open', p_category text default null, p_priority text default null,
  p_find text default null, p_page integer default 0, p_quiet integer default null
)
returns setof jsonb language sql stable security invoker set search_path = ''
as $$ select * from private.support_list(p_view, p_category, p_priority, p_find, p_page, p_quiet); $$;
create function public.support_case(p_ref text)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.support_case(p_ref); $$;
create function public.support_answer(p_id uuid, p_body text, p_status text)
returns void language sql security invoker set search_path = ''
as $$ select private.support_answer(p_id, p_body, p_status); $$;
create function public.support_change(
  p_id uuid, p_status text default null, p_priority text default null, p_category text default null
)
returns void language sql security invoker set search_path = ''
as $$ select private.support_change(p_id, p_status, p_priority, p_category); $$;
create function public.support_review(p_id uuid, p_close boolean default false)
returns void language sql security invoker set search_path = ''
as $$ select private.support_review(p_id, p_close); $$;
create function public.support_delete(p_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.support_delete(p_id); $$;

revoke all on function
  public.support_send(text, text, text, text, text, jsonb), public.support_file_stored(uuid),
  public.support_file(uuid, text), public.support_open(uuid, text),
  public.support_reply(text, uuid, text, jsonb), public.claim_removals(integer), public.finish_removals(),
  public.support_mine(boolean), public.support_hide(uuid, boolean), public.support_counts(),
  public.support_list(text, text, text, text, integer, integer), public.support_case(text),
  public.support_answer(uuid, text, text), public.support_change(uuid, text, text, text),
  public.support_review(uuid, boolean), public.support_delete(uuid)
from public, anon, authenticated;
grant execute on function
  public.support_send(text, text, text, text, text, jsonb), public.support_file_stored(uuid),
  public.support_file(uuid, text), public.support_open(uuid, text),
  public.support_reply(text, uuid, text, jsonb), public.claim_removals(integer), public.finish_removals()
to anon, authenticated;
grant execute on function
  public.support_mine(boolean), public.support_hide(uuid, boolean), public.support_counts(),
  public.support_list(text, text, text, text, integer, integer), public.support_case(text),
  public.support_answer(uuid, text, text), public.support_change(uuid, text, text, text),
  public.support_review(uuid, boolean), public.support_delete(uuid)
to authenticated;
