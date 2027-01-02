-- Migration 20261228160000_support: who reaches which request, guests' keys, limits, pictures,
-- reopening and what stays after an account is deleted. Made-up people and texts only.
begin;
select no_plan();

create function pg_temp.id(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-25000000' || lpad(p, 4, '0'))::uuid; $$;
select tests.create_user(pg_temp.id('a'), 'admin-250@example.test', 'Placeholder Admin');
select tests.make_admin(pg_temp.id('a'));
select tests.create_user(pg_temp.id('1001'), 'reader-250a@example.test', 'Placeholder Reader A');
select tests.create_user(pg_temp.id('1002'), 'reader-250b@example.test', 'Placeholder Reader B');
select private.set_server_key(repeat('cd', 32));

create function pg_temp.server(p boolean) returns void language sql as $$
  select set_config('request.headers', case when p then json_build_object('x-site-key', repeat('cd', 32))::text else '{}' end, true); $$;
create function pg_temp.guest(p_body text, p_email text default 'guest@example.test', p_network text default null, p_category text default 'reading', p_files jsonb default '[]')
returns jsonb language sql as $$ select public.support_send(p_category, p_body, 'en', p_email, p_network, p_files); $$;
-- Emails due now, without sending them; and the newest key a guest was sent.
create function pg_temp.mails() returns text language plpgsql security definer as $$
declare v text; k text;
begin
  perform pg_temp.server(true);
  create temp table if not exists box (kind text, address text, detail jsonb, n serial);
  insert into box (kind, address, detail) select m.kind, m.address, m.detail from public.claim_mail(50) m;
  select coalesce(string_agg(kind, ', ' order by kind), '') into v from box where n > coalesce(current_setting('tests.box', true)::integer, 0);
  perform set_config('tests.box', (select coalesce(max(n), 0)::text from box), true);
  select detail ->> 'key' into k from box where detail ? 'key' order by n desc limit 1;
  perform set_config('tests.key', coalesce(k, ''), true);
  return v;
end $$;
create function pg_temp.key() returns text language sql as $$ select current_setting('tests.key'); $$;
create function pg_temp.forget() returns void language plpgsql security definer as $$
begin delete from private.support_events; end $$;
create temp table made (n text primary key, r jsonb);
grant all on made to anon, authenticated;
create function pg_temp.of(p text) returns uuid language sql security definer as $$
  select id from private.support_requests where ref = (select r ->> 'ref' from made where n = p); $$;

-- ── 1. A reader ───────────────────────────────────────────────────────────────────────────
select tests.authenticate_as(pg_temp.id('1001'));
insert into made select 'one', public.support_send('technical', 'Placeholder request', 'ne');
select is((select r ->> 'outcome' from made where n = 'one'), 'sent', 'a reader needs no key of the server');
select matches((select r ->> 'ref' from made where n = 'one'), '^GAU-20[0-9]{2}-00001$', 'the reference');
select is(public.support_send('technical', '  placeholder  REQUEST ', 'ne') ->> 'ref', (select r ->> 'ref' from made where n = 'one'), 'the same words within ten minutes: the same request');
select is((select count(*)::integer from public.support_mine()), 1, 'one request');
select is((select m ->> 'status' from public.support_mine() m), 'submitted', 'submitted');
select ok(not (select m ? 'priority' from public.support_mine(true) m), 'without a word about the priority');
select throws_ok($$ select public.support_send('technical', 'Placeholder', 'ne', null, null, '[{"bytes":10,"width":1,"height":1}]') $$, '42501', null, 'a picture cannot be announced past the server');
select throws_ok($$ select public.support_send('urgent', 'Placeholder', 'ne') $$, '23514', null, 'ten categories');
select throws_ok($$ select * from private.support_requests $$, '42501', null, 'the tables are closed');
select tests.authenticate_as(pg_temp.id('1002'));
select is((select count(*)::integer from public.support_mine()), 0, 'another reader has none');
select is(public.support_open(((select r from made where n = 'one') ->> 'id')::uuid), null, 'and cannot open it');
select throws_ok($$ select public.support_reply('Placeholder', ((select r from made where n = 'one') ->> 'id')::uuid) $$, '42501', null, 'or answer it');
select throws_ok($$ select public.support_hide(((select r from made where n = 'one') ->> 'id')::uuid, true) $$, '42501', null, 'or hide it');
select throws_ok($$ select * from public.support_counts() $$, '42501', null, 'or see the author''s numbers');
select throws_ok($$ select * from public.support_list() $$, '42501', null, 'or lists');
select throws_ok($$ select public.support_case('GAU-2026-00001') $$, '42501', null, 'or a case by its number');
select throws_ok($$ select public.support_answer(((select r from made where n = 'one') ->> 'id')::uuid, 'Placeholder', 'resolved') $$, '42501', null, 'or answer as the author');
select throws_ok($$ select public.support_review(((select r from made where n = 'one') ->> 'id')::uuid, true) $$, '42501', null, 'or close one that is quiet');
select tests.as_anon();
select throws_ok($$ select pg_temp.guest('Placeholder') $$, '42501', null, 'a guest only through the site''s server');
select throws_ok($$ select public.support_open(null, repeat('0', 64)) $$, '42501', null, 'as every key');
select throws_ok($$ select * from public.support_mine() $$, '42501', null, 'a guest has no list');
select tests.as_owner();
select is(pg_temp.mails(), 'author_support, support_received', 'a confirmation, and one for the author');
select is((select detail from box where kind = 'author_support'), jsonb_build_object('ref', (select r ->> 'ref' from made where n = 'one'), 'priority', 'normal', 'category', 'technical'), 'which holds no words and no name');
select is((select address from box where kind = 'author_support'), null, 'nor the author''s address');

-- ── 2. A guest and the key ────────────────────────────────────────────────────────────────
select tests.as_anon();
select pg_temp.server(true);
insert into made select 'guest', pg_temp.guest('Placeholder guest request');
select is((select r ->> 'id' from made where n = 'guest'), null, 'the page gets the number only');
select tests.as_owner();
select is(pg_temp.mails(), 'author_support, support_received', 'the guest gets the way in by email');
select is(length(pg_temp.key()), 64, '32 random bytes');
select is((select count(*)::integer from private.support_keys where sha256 = extensions.digest(pg_temp.key(), 'sha256')), 1, 'kept as a fingerprint only');
select set_config('tests.first', pg_temp.key(), true);
select tests.as_anon();
select is(public.support_open(null, pg_temp.key()) ->> 'ref', (select r ->> 'ref' from made where n = 'guest'), 'the key opens it');
select is(public.support_open(null, repeat('0', 64)), null, 'another one opens nothing');
select is(public.support_open(null, (select r ->> 'ref' from made where n = 'guest')), null, 'the number opens nothing');
select is(public.support_open(((select r from made where n = 'one') ->> 'id')::uuid, pg_temp.key()) ->> 'ref', (select r ->> 'ref' from made where n = 'guest'), 'a key opens its own request, whatever else is asked for');
select pg_temp.server(false);
select throws_ok($$ select public.support_open(null, pg_temp.key()) $$, '42501', null, 'not past the site''s server');
select pg_temp.server(true);
select is(public.support_reply('Placeholder guest answer', null, pg_temp.key()) ->> 'outcome', 'sent', 'and answers it');
select is(public.support_reply('placeholder GUEST answer', null, pg_temp.key()) ->> 'outcome', 'same', 'once');
select is(jsonb_array_length(public.support_open(null, pg_temp.key()) -> 'messages'), 2, 'two messages');

-- ── 3. The author ─────────────────────────────────────────────────────────────────────────
select tests.authenticate_as(pg_temp.id('a'), 'aal1');
select throws_ok($$ select * from public.support_list() $$, '42501', null, 'not without the second factor');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select throws_ok($$ select public.support_send('technical', 'Placeholder', 'en') $$, '42501', null, 'the author does not write to themselves');
select results_eq($$ select open, urgent, fresh from public.support_counts() $$, $$ values (2, 0, 2) $$, 'two are waiting');
select is((select count(*)::integer from public.support_list(p_find => '2')), 1, 'found by the end of the number');
select is((select l ->> 'email' from public.support_list(p_find => (select r ->> 'ref' from made where n = 'guest')) l), 'guest@example.test', 'or all of it');
select is((select count(*)::integer from public.support_list(p_category => 'reading')), 1, 'by category');
select is((select count(*)::integer from public.support_list(p_priority => 'urgent')), 0, 'by priority');
select public.support_change(pg_temp.of('guest'), p_priority => 'urgent');
select is((select l ->> 'ref' from public.support_list() l limit 1), (select r ->> 'ref' from made where n = 'guest'), 'urgent ones come first');
select public.support_answer(pg_temp.of('one'), 'Placeholder answer', 'waiting');
select public.support_answer(pg_temp.of('one'), 'Placeholder answer', 'waiting');
select public.support_answer(pg_temp.of('guest'), 'Placeholder answer to a guest', 'resolved');
select results_eq($$ select open, urgent, fresh from public.support_counts() $$, $$ values (0, 0, 0) $$, 'nothing is waiting for the author');
select tests.as_owner();
select is(pg_temp.mails(), 'author_support_reply, support_reply, support_reply', 'each side gets one email');
select ok(not exists (select 1 from box where detail::text like '%Placeholder answer%'), 'without the words of the answer');
select isnt(pg_temp.key(), current_setting('tests.first'), 'a new key with every email');
select tests.authenticate_as(pg_temp.id('1001'));
select is((select string_agg(kind || ' ' || (detail ->> 'status'), ', ') from public.my_notifications()), 'support_reply waiting', 'the reader has a notice, once');
select is(public.support_open((select (m ->> 'id')::uuid from public.support_mine() m)) ->> 'status', 'waiting', 'awaiting your response');
select throws_ok($$ select public.support_hide((select (m ->> 'id')::uuid from public.support_mine() m), true) $$, '42501', null, 'an open one cannot be put away');
select is(public.support_reply('Placeholder reader answer', (select (m ->> 'id')::uuid from public.support_mine() m)) ->> 'outcome', 'sent', 'answered');
select is((select m ->> 'status' from public.support_mine() m), 'review', 'under review again');
select public.support_reply('Placeholder more ' || n, (select (m ->> 'id')::uuid from public.support_mine() m)) from generate_series(1, 8) n;
select throws_ok($$ select public.support_reply('Placeholder one more', (select (m ->> 'id')::uuid from public.support_mine() m)) $$, 'PT429', null, 'ten messages an hour');

-- ── 4. Resolved: 14 days ──────────────────────────────────────────────────────────────────
select tests.as_anon();
select pg_temp.server(true);
select is(public.support_open(null, pg_temp.key()) ->> 'status', 'resolved', 'the guest sees it resolved');
select is((public.support_open(null, pg_temp.key()) ->> 'reopen_until')::timestamptz, now() + interval '14 days', 'with 14 days to open it again');
select tests.as_owner();
update private.support_requests set resolved_at = now() - interval '13 days 23 hours' where resolved_at is not null;
select tests.as_anon();
select is(public.support_reply('Placeholder not solved', null, pg_temp.key()) ->> 'outcome', 'sent', 'on the last day it opens again');
select is(public.support_open(null, pg_temp.key()) ->> 'status', 'review', 'with its number and conversation');
select is(jsonb_array_length(public.support_open(null, pg_temp.key()) -> 'messages'), 4, 'all of it');
select tests.as_owner();
select is((select resolved_at from private.support_requests where id = pg_temp.of('guest')), null, 'the 12 months start again later');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select public.support_change(pg_temp.of('guest'), p_status => 'resolved');
select public.support_change(pg_temp.of('one'), p_status => 'resolved');
select tests.as_owner();
update private.support_requests set resolved_at = now() - interval '14 days';
select tests.as_anon();
select is(public.support_open(null, pg_temp.key()), null, 'after 14 days the link is over');
select throws_ok($$ select public.support_reply('Placeholder late', null, pg_temp.key()) $$, '42501', null, 'and takes no answer');
select tests.authenticate_as(pg_temp.id('1001'));
select is((select m ->> 'status' from public.support_mine() m), 'closed', 'closed by itself');
select throws_ok($$ select public.support_reply('Placeholder late', (select (m ->> 'id')::uuid from public.support_mine() m)) $$, 'PT409', null, 'a closed one takes no answer');
select is((select count(*)::integer from public.support_mine(true) m where jsonb_array_length(m -> 'messages') > 1), 1, 'its reader can still read it');
select public.support_hide((select (m ->> 'id')::uuid from public.support_mine() m), true);
select is((select m ->> 'hidden' from public.support_mine() m), 'true', 'and put it away');
select tests.as_owner();
select is((select count(*)::integer from private.support_requests where id = pg_temp.of('one')), 1, 'the record stays');
-- A key by itself ends too.
update private.support_requests set status = 'review', resolved_at = null where id = pg_temp.of('guest');
update private.support_keys set expires_at = now();
select tests.as_anon();
select is(public.support_open(null, pg_temp.key()), null, 'a key has its own end');

-- ── 5. Limits ─────────────────────────────────────────────────────────────────────────────
select tests.as_owner();
select pg_temp.forget();
select tests.authenticate_as(pg_temp.id('1002'));
select public.support_send('technical', 'Placeholder number ' || n, 'en') from generate_series(1, 5) n;
select throws_ok($$ select public.support_send('technical', 'Placeholder number 6', 'en') $$, 'PT429', null, 'a reader: five an hour');
select is(public.support_send('concern', 'Placeholder safety', 'en') ->> 'outcome', 'sent', 'somebody in trouble is still heard');
select tests.as_anon();
select pg_temp.server(true);
select pg_temp.guest('Placeholder number ' || n) from generate_series(1, 3) n;
select throws_ok($$ select pg_temp.guest('Placeholder number 4') $$, 'PT429', null, 'a guest: three an hour');
select throws_ok($$ select pg_temp.guest('Placeholder number 4', 'GUEST@example.test ') $$, 'PT429', null, 'however the address is written');
select is(pg_temp.guest('Placeholder privacy', p_category => 'privacy') ->> 'outcome', 'sent', 'privacy is still heard');
select is(pg_temp.guest('Placeholder number 1', 'other@example.test') ->> 'outcome', 'sent', 'another guest is not affected');
select tests.as_owner();
update private.support_events set created_at = created_at - interval '61 minutes';
select tests.as_anon();
select is(pg_temp.guest('Placeholder number 5') ->> 'outcome', 'sent', 'after an hour again');
-- One network with many people.
select pg_temp.guest('Placeholder shared ' || n, 'shared' || n || '@example.test', 'net-1') from generate_series(1, 3) n;
insert into made select 'fourth', pg_temp.guest('Placeholder shared 4', 'shared4@example.test', 'net-1');
select is((select r ->> 'outcome' from made where n = 'fourth'), 'confirm', 'a fourth from one network is not refused but asked to confirm');
select is(pg_temp.guest('Placeholder elsewhere', 'shared5@example.test', 'net-2') ->> 'outcome', 'sent', 'another network is not affected');
select tests.as_owner();
select is((select count(*)::integer from private.support_requests where id = pg_temp.of('fourth') and confirmed_at is null), 1, 'not confirmed yet');
select pg_temp.mails();
select set_config('tests.key', (select detail ->> 'key' from box where kind = 'support_confirm'), true);
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select is(public.support_case((select r ->> 'ref' from made where n = 'fourth')), null, 'the author does not get it yet');
select tests.as_anon();
select isnt(public.support_open(null, pg_temp.key()), null, 'opening the link');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select isnt(public.support_case((select r ->> 'ref' from made where n = 'fourth')), null, 'confirms it');
select tests.as_owner();
select ok(not exists (select 1 from private.support_events where encode(key, 'escape') like '%net-1%'), 'no network is readable');
insert into private.support_events (key) select extensions.digest('network:net-3', 'sha256') from generate_series(1, 30);
select tests.as_anon();
select throws_ok($$ select pg_temp.guest('Placeholder flood', 'flood@example.test', 'net-3') $$, 'PT429', null, 'thirty an hour from one is a flood');
select throws_ok($$ select pg_temp.guest('Placeholder', 'not an address') $$, '23514', null, 'an answer needs an address');

-- ── 6. Priorities ─────────────────────────────────────────────────────────────────────────
select tests.as_owner();
select results_eq($$ select private.support_priority(c, b) from (values
    ('concern', 'x', 1), ('account', 'I think my account was hacked', 2), ('account', 'मेरो खाता ह्याक भयो', 3),
    ('account', 'I cannot sign in', 4), ('privacy', 'A copy please', 5), ('appeal', 'x', 6), ('reading', 'x', 7),
    ('technical', 'x', 8), ('comments', 'x', 9), ('feedback', 'x', 10), ('comments', 'He posted my home address', 11)) v (c, b, n) order by n $$,
  array['urgent', 'urgent', 'urgent', 'high', 'high', 'high', 'normal', 'normal', 'normal', 'low', 'urgent'], 'suggested by the rules');

-- ── 7. Pictures ───────────────────────────────────────────────────────────────────────────
select pg_temp.forget();
select tests.as_anon();
insert into made select 'pics', pg_temp.guest('Placeholder with pictures', 'pictures@example.test', null, 'technical',
  '[{"bytes":1000,"width":10,"height":10},{"bytes":1000,"width":10,"height":10}]');
select is(jsonb_array_length((select r -> 'files' from made where n = 'pics')), 2, 'two pictures, two tickets');
select lives_ok($$ insert into storage.objects (bucket_id, name) select 'support', f ->> 'path' from made, jsonb_array_elements(r -> 'files') f where n = 'pics' $$, 'each can be stored');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('support', 'requests/other.webp') $$, '42501', null, 'and nothing else');
select public.support_file_stored((r -> 'files' -> 0 ->> 'id')::uuid) from made where n = 'pics';
select throws_ok($$ select pg_temp.guest('Placeholder four', 'pictures@example.test', null, 'technical', '[{},{},{},{}]') $$, '22023', null, 'at most three');
select throws_ok($$ select pg_temp.guest('Placeholder big', 'pictures@example.test', null, 'technical', '[{"bytes":5242881,"width":10,"height":10}]') $$, '23514', null, 'of 5 MB');
select tests.as_owner();
delete from private.file_tickets;
select pg_temp.mails();
select tests.as_anon();
select is((select count(*)::integer from storage.objects where bucket_id = 'support'), 0, 'without a ticket nothing is there');
select is(public.support_file((r -> 'files' -> 0 ->> 'id')::uuid, repeat('0', 64)), null, 'no picture without the right key') from made where n = 'pics';
select is(public.support_file((r -> 'files' -> 0 ->> 'id')::uuid, pg_temp.key()), r -> 'files' -> 0 ->> 'path', 'with it') from made where n = 'pics';
select is((select count(*)::integer from storage.objects where bucket_id = 'support'), 1, 'a ticket for that one');
select is(public.support_file((r -> 'files' -> 1 ->> 'id')::uuid, pg_temp.key()), null, 'one that never arrived is not shown') from made where n = 'pics';
select tests.authenticate_as(pg_temp.id('1002'));
select pg_temp.server(true);
select is(public.support_file((r -> 'files' -> 0 ->> 'id')::uuid), null, 'a reader does not get another''s picture') from made where n = 'pics';
select pg_temp.server(false);
select throws_ok($$ select public.support_file((select (r -> 'files' -> 0 ->> 'id')::uuid from made where n = 'pics')) $$, '42501', null, 'nor anybody past the server');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select pg_temp.server(true);
select isnt(public.support_file((r -> 'files' -> 0 ->> 'id')::uuid), null, 'the author does') from made where n = 'pics';
select public.support_delete(pg_temp.of('pics'));
select tests.as_anon();
select is((select count(*)::integer from public.claim_removals()), 2, 'deleting a request leaves its files for the job');
select is((select count(*)::integer from storage.objects where bucket_id = 'support'), 2, 'which may delete them');
select is(public.finish_removals(), 0, 'and forgets them');
select tests.as_owner();
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where bucket_id = 'support';
select tests.as_anon();
select is(public.finish_removals(), 2, 'only when they are gone');

-- ── 8. An appeal is not made twice ────────────────────────────────────────────────────────
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select public.decide_account(pg_temp.id('1001'), 2, 'spam', 'Placeholder reason');
select tests.authenticate_as(pg_temp.id('1001'));
select is(public.support_send('appeal', 'Placeholder appeal', 'en') ->> 'outcome', 'notice', 'the notice has its own appeal');
select is(public.support_send('technical', 'Placeholder other matter', 'en') ->> 'outcome', 'sent', 'a restricted reader can ask for help');
select tests.authenticate_as(pg_temp.id('1002'));
select pg_temp.forget();
select is(public.support_send('appeal', 'Placeholder appeal', 'en') ->> 'outcome', 'sent', 'without one it is a request');

-- ── 9. Without news: 30, 60 and 90 days (owner, 2026-12-29) ───────────────────────────────
select tests.as_owner();
delete from private.support_requests;
delete from private.outbox;
delete from public.notifications;
insert into private.support_requests (id, ref, user_id, guest_email, locale, category, priority, status, words, last_at, resolved_at, closed_at, confirmed_at) values
  (pg_temp.id('29'), 'GAU-2020-00029', null, 'guest@example.test', 'en', 'other', 'normal', 'submitted', '\x00', now() - interval '30 days' + interval '1 minute', null, null, now()),
  (pg_temp.id('30'), 'GAU-2020-00030', null, 'guest@example.test', 'en', 'other', 'low', 'submitted', '\x00', now() - interval '30 days', null, null, now()),
  (pg_temp.id('60'), 'GAU-2020-00060', pg_temp.id('1001'), null, 'en', 'reading', 'urgent', 'waiting', '\x00', now() - interval '60 days', null, null, now()),
  (pg_temp.id('90'), 'GAU-2020-00090', null, 'guest@example.test', 'en', 'concern', 'normal', 'review', '\x00', now() - interval '3 years', null, null, now()),
  (pg_temp.id('91'), 'GAU-2020-00091', pg_temp.id('1002'), null, 'en', 'reading', 'normal', 'resolved', '\x00', now() - interval '13 days', now() - interval '13 days', null, now()),
  (pg_temp.id('92'), 'GAU-2020-00092', pg_temp.id('1002'), null, 'en', 'reading', 'normal', 'closed', '\x00', now() - interval '200 days', now() - interval '210 days', now() - interval '200 days', now()),
  (pg_temp.id('93'), 'GAU-2020-00093', null, 'guest@example.test', 'en', 'reading', 'normal', 'submitted', '\x00', now() - interval '100 days', null, null, null);
insert into private.support_messages (request_id, from_author, body) select id, false, 'Placeholder message' from private.support_requests;
create function pg_temp.row(p text) returns jsonb language sql as $$
  select l from public.support_list('all') l where l ->> 'ref' = 'GAU-2020-000' || p; $$;
create function pg_temp.back(p text, p_time interval) returns void language sql security definer as $$
  update private.support_requests set last_at = last_at - p_time, reviewed_at = reviewed_at - p_time where id = pg_temp.id(p); $$;
grant execute on function pg_temp.back(text, interval) to authenticated;
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select results_eq($$ select l ->> 'ref', (l ->> 'quiet')::integer from public.support_list('quiet') l $$,
  $$ values ('GAU-2020-00090', 90), ('GAU-2020-00060', 60), ('GAU-2020-00030', 30) $$, 'the quietest first; not a day too early, nothing settled or unconfirmed');
select results_eq($$ select open, waiting, quiet30, quiet60, quiet90 from public.support_counts() $$, $$ values (3, 4, 1, 1, 1) $$, 'counted, each once');
select results_eq($$ select l ->> 'ref' from public.support_list('all', p_quiet => 60) l $$, array['GAU-2020-00060'], 'the filter');
select is((select count(*)::integer from public.support_list(p_quiet => 60)), 0, 'together with a view');
select results_eq($$ select l ->> 'ref' from public.support_list('all') l where (l ->> 'individual')::boolean $$, array['GAU-2020-00090'], 'a concern is looked at one by one');
select throws_ok($$ select public.support_review(pg_temp.id('60'), true) $$, 'PT409', null, 'no closing before 90 days');
select throws_ok($$ select public.support_review(pg_temp.id('29'), false) $$, 'PT409', null, 'and no review of what is not quiet');
select throws_ok($$ select public.support_review(pg_temp.id('91'), true) $$, 'PT409', null, 'or settled');
select public.support_review(pg_temp.id('30'));
select is(pg_temp.row('30') ->> 'quiet', '0', 'looked at: away until the next step');
select is(pg_temp.row('30') ->> 'status', 'submitted', 'and still open');
select pg_temp.back('30', interval '29 days 23 hours');
select is(pg_temp.row('30') ->> 'quiet', '0', 'not before 60 days');
select pg_temp.back('30', interval '1 hour');
select is(pg_temp.row('30') ->> 'quiet', '60', 'the days go on counting: a review');
select pg_temp.back('30', interval '30 days');
select is(pg_temp.row('30') ->> 'quiet', '90', 'then the decision');
select public.support_review(pg_temp.id('30'));
select pg_temp.back('30', interval '29 days');
select is(pg_temp.row('30') ->> 'quiet', '0', 'kept open');
select pg_temp.back('30', interval '1 day');
select results_eq($$ select r ->> 'quiet', r ->> 'quiet_days', r ->> 'status' from pg_temp.row('30') r $$, $$ values ('90', '120', 'submitted') $$, 'asked again after 30 more days, never closed by itself');
-- News takes it off the list.
select tests.authenticate_as(pg_temp.id('1001'));
select ok(not (select m ?| array['quiet', 'quiet_days', 'reviewed', 'individual'] from public.support_mine() m), 'the reader is not shown any of it');
select public.support_reply('Placeholder news', pg_temp.id('60'));
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select is(pg_temp.row('60') ->> 'quiet', '0', 'a message starts the days again');
select throws_ok($$ select public.support_review(pg_temp.id('60'), true) $$, 'PT409', null, 'and is not closed over');
select tests.as_owner();
select is((select count(*)::integer from public.notifications) + (select count(*)::integer from private.outbox where kind not like 'author%'), 0, 'nobody was written to so far');
select set_config('request.headers', json_build_object('x-site-key', repeat('cd', 32))::text, true);
update private.site_settings set retention_enabled = true;
select public.run_jobs();
update private.site_settings set retention_enabled = false;
select results_eq($$ select ref, status from private.support_requests where ref in ('GAU-2020-00030', 'GAU-2020-00090') order by ref $$,
  $$ values ('GAU-2020-00030', 'submitted'), ('GAU-2020-00090', 'review') $$, 'the regular job neither closes nor deletes an open one, even switched on');
-- The author closes one.
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select public.support_review(pg_temp.id('90'), true);
select is(pg_temp.row('90') ->> 'status', 'resolved', 'closed by the author: 14 days to write back');
select is(pg_temp.row('90') ->> 'closed', null, 'not finally yet');
select is((select count(*)::integer from public.support_list('quiet') l where l ->> 'ref' = 'GAU-2020-00090'), 0, 'and off the list');
select tests.as_owner();
select is((select string_agg(kind || ' ' || (detail ->> 'status'), ', ') from private.outbox where address = 'guest@example.test'), 'support_status resolved', 'the sender is told');
select results_eq($$ select meta ->> 'closed' from public.audit_log where action = 'support.reviewed' and entity_id = pg_temp.id('90') $$, array['true'], 'recorded');

-- The 12 months count from the final closure.
create function pg_temp.closed(p text) returns timestamptz language sql as $$
  select private.support_closed_at(r) from private.support_requests r where r.id = pg_temp.id(p); $$;
select is(pg_temp.closed('91'), null, 'resolved 13 days ago: not closed');
update private.support_requests set resolved_at = now() - interval '20 days' where id = pg_temp.id('91');
select is(pg_temp.closed('91'), now() - interval '6 days', 'closed by itself after 14 days');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select public.support_change(pg_temp.id('91'), 'closed', 'low', 'reading');
select tests.as_owner();
select is(pg_temp.closed('91'), now() - interval '6 days', 'saving the form does not move it');
select is((select count(*)::integer from public.notifications where user_id = pg_temp.id('1002')), 0, 'or tell the reader anything');
select is(pg_temp.closed('92'), now() - interval '200 days', 'closed by the author: that day');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select public.support_change(pg_temp.id('92'), 'review');
select tests.as_owner();
select is(pg_temp.closed('92'), null, 'opened again: nothing runs');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select public.support_change(pg_temp.id('92'), 'closed');
select tests.as_owner();
select is(pg_temp.closed('92'), now(), 'and the next closure counts');
update private.support_requests set status = 'review', closed_at = null, resolved_at = null, last_at = now() where id = pg_temp.id('92');
insert into public.appeals (decision_id, user_id, body)
  select id, user_id, 'Placeholder appeal' from public.account_decisions where user_id = pg_temp.id('1001');
select ok(private.support_individual(r), 'somebody with an open appeal is looked at one by one') from private.support_requests r where id = pg_temp.id('60');

-- ── 10. A deleted account ─────────────────────────────────────────────────────────────────
delete from auth.users where id = pg_temp.id('1002');
select results_eq($$ select status, user_id, pg_temp.closed('92') = now() from private.support_requests where id = pg_temp.id('92') $$, $$ values ('closed', null::uuid, true) $$, 'its open requests are closed that day and belong to nobody');
select is(pg_temp.closed('91'), now() - interval '6 days', 'one that was closed keeps its day');
select is((select count(*)::integer from public.audit_log where action like 'support.%' and meta::text like '%Placeholder%'), 0, 'the records hold no words');

select * from finish();
rollback;
