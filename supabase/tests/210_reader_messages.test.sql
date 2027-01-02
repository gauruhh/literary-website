-- Migration 20261228120000_reader_messages: notices, the email queue, the server key and the
-- five-minute grouping of reply emails. Time is moved by moving the stored moments. Fabricated.
begin;
select no_plan();

select tests.create_user('11111111-1111-1111-1111-111111112100', 'reader-210a@example.test', 'Placeholder Reader A');
select tests.create_user('22222222-2222-2222-2222-222222222100', 'reader-210b@example.test', 'Placeholder Reader B');
select tests.create_user('33333333-3333-3333-3333-333333332100', 'reader-210c@example.test', 'Placeholder Reader C');
select tests.create_work('00000000-0000-0000-0000-000000002101', 'placeholder-notices');
select tests.create_work('00000000-0000-0000-0000-000000002102', 'placeholder-notices-locked');
update public.works set comments_enabled = true where slug like 'placeholder-notices%';
update public.works set access_level = 'protected' where slug = 'placeholder-notices-locked';
insert into private.work_access_keys (work_id, key_hash, key_version)
  values ('00000000-0000-0000-0000-000000002102', extensions.crypt('x', extensions.gen_salt('bf', 4)), 1);
insert into private.work_access_grants (user_id, work_id, key_version)
  select u, '00000000-0000-0000-0000-000000002102', 1
  from unnest(array['11111111-1111-1111-1111-111111112100', '22222222-2222-2222-2222-222222222100']::uuid[]) u;

create function pg_temp.due() returns setof text language sql as $$
  select kind || ':' || address || ':' || locale || ':' || coalesce(jsonb_array_length(detail -> 'replies'), 0)
  from public.claim_mail(50); $$;
create function pg_temp.minutes(p integer) returns void language sql as $$
  update private.outbox set due_at = due_at - p * interval '1 minute',
         claimed_until = claimed_until - p * interval '1 minute',
         created_at = created_at - p * interval '1 minute'; $$;
create function pg_temp.key(p text) returns void language sql as $$
  select set_config('request.headers', json_build_object('x-site-key', p)::text, true); $$;

-- ── The server key ───────────────────────────────────────────────────────────────────────
select throws_ok($$ select private.set_server_key('short') $$, '22023', null, 'a weak server key is refused');
select tests.as_anon();
select throws_ok($$ select * from public.claim_mail(1) $$, '42501', null, 'without a key set nobody is the server');
select tests.as_owner();
select private.set_server_key(repeat('ab', 32));
select is((select server_key_sha256 = extensions.digest(repeat('ab', 32), 'sha256') from private.site_settings),
  true, 'only the hash is kept');
select tests.as_anon();
select throws_ok($$ select * from public.claim_mail(1) $$, '42501', null, 'no key: refused');
select pg_temp.key(repeat('cd', 32));
select throws_ok($$ select * from public.claim_mail(1) $$, '42501', null, 'another key: refused');
select throws_ok($$ select public.finish_mail(gen_random_uuid(), gen_random_uuid(), 'sent') $$, '42501', null, 'and nothing can be reported');
select pg_temp.key(repeat('ab', 32));
select is_empty($$ select * from public.claim_mail(1) $$, 'the right key: nothing is waiting');
select throws_ok($$ select private.set_server_key(repeat('cd', 32)) $$, '42501', null, 'the key cannot be set through the API');

-- ── A reply gives a notice at once and an email later ────────────────────────────────────
select tests.authenticate_as('11111111-1111-1111-1111-111111112100');
insert into public.comments (id, work_id, body) values
  ('00000000-0000-0000-0000-0000000021a1', '00000000-0000-0000-0000-000000002101', 'Placeholder comment'),
  ('00000000-0000-0000-0000-0000000021a2', '00000000-0000-0000-0000-000000002102', 'Placeholder locked comment');
insert into public.comments (work_id, parent_id, body) values
  ('00000000-0000-0000-0000-000000002101', '00000000-0000-0000-0000-0000000021a1', 'Placeholder answer to oneself');
select is(public.unread_notifications(), 0, 'answering oneself gives no notice');
select tests.authenticate_as('22222222-2222-2222-2222-222222222100');
insert into public.comments (id, work_id, parent_id, body) values
  ('00000000-0000-0000-0000-0000000021b1', '00000000-0000-0000-0000-000000002101', '00000000-0000-0000-0000-0000000021a1', 'Placeholder reply 1'),
  ('00000000-0000-0000-0000-0000000021b2', '00000000-0000-0000-0000-000000002101', '00000000-0000-0000-0000-0000000021a1', 'Placeholder reply 2'),
  ('00000000-0000-0000-0000-0000000021b3', '00000000-0000-0000-0000-000000002102', '00000000-0000-0000-0000-0000000021a2', 'Placeholder locked reply');
select is(public.unread_notifications(), 0, 'whoever replies is told nothing');
select is_empty($$ select 1 from public.notifications $$, 'and cannot see the notices of the other reader');
select throws_ok($$ insert into public.notifications (user_id, kind) values (auth.uid(), 'policy') $$, '42501', null,
  'nobody writes a notice through the API');
select tests.authenticate_as('11111111-1111-1111-1111-111111112100');
select is(public.unread_notifications(), 3, 'three replies, three notices, at once');
select is((select count(*)::integer from public.my_notifications() where reader = 'Placeholder Reader B'
             and kind = 'reply' and unread), 3, 'with the name of who replied');
select is((select count(*)::integer from public.my_notifications() n where n::text like '%Placeholder reply%'), 0,
  'and never the words of the reply');
select tests.as_owner();
select is((select count(*)::integer from private.outbox where kind = 'replies'), 1, 'one email waits for all of them');
select is_empty($$ select pg_temp.due() $$, 'and is not due for five minutes');
select pg_temp.minutes(4);
select is_empty($$ select pg_temp.due() $$, 'nor after four');
select pg_temp.minutes(1);
select results_eq($$ select pg_temp.due() $$, array['replies:reader-210a@example.test:ne:3'],
  'after five: one email for the three, in the reader''s language');
select is_empty($$ select pg_temp.due() $$, 'a second run at the same time gets nothing');

-- Reported by whoever holds it, and only by them.
select public.finish_mail(id, gen_random_uuid(), 'sent') from private.outbox;
select is((select count(*)::integer from private.outbox where done_at is null), 1, 'another claim finishes nothing');
select public.finish_mail(id, claim, 'retry') from private.outbox;
select pg_temp.minutes(1);
select results_eq($$ select pg_temp.due() $$, array['replies:reader-210a@example.test:ne:3'], 'a failed attempt is repeated');
select public.finish_mail(id, claim, 'sent') from private.outbox;
select pg_temp.minutes(60);
select is_empty($$ select pg_temp.due() $$, 'once sent, never again');
select is((select outcome from private.outbox), 'sent', 'and it is kept as sent');

-- ── What is left out of the email ────────────────────────────────────────────────────────
delete from private.outbox;
update public.notifications set emailed_at = null;
insert into private.outbox (kind, user_id) values ('replies', '11111111-1111-1111-1111-111111112100');
savepoint one;
update public.notifications set read_at = now() where comment_id = '00000000-0000-0000-0000-0000000021b1';
update public.comments set status = 'hidden' where id = '00000000-0000-0000-0000-0000000021b2';
delete from private.work_access_grants where user_id = '11111111-1111-1111-1111-111111112100';
select is_empty($$ select pg_temp.due() $$, 'read, hidden, no longer readable: nothing left, no email');
select is((select outcome from private.outbox), 'nothing', 'and the row is closed');
select tests.authenticate_as('11111111-1111-1111-1111-111111112100');
select is(public.unread_notifications(), 0, 'the account does not count them either');
select is((select count(*)::integer from public.my_notifications()), 1, 'only the read one is listed');
select tests.as_owner();
rollback to one;
delete from public.comments where id = '00000000-0000-0000-0000-0000000021b1';
select is((select count(*)::integer from public.notifications where comment_id is not null), 2, 'a deleted reply takes its notice with it');
select results_eq($$ select pg_temp.due() $$, array['replies:reader-210a@example.test:ne:2'], 'and leaves the email');
rollback to one;
update public.profile_settings set reply_emails = false where user_id = '11111111-1111-1111-1111-111111112100';
select is_empty($$ select pg_temp.due() $$, 'switched off while it waited: no email');
rollback to one;

-- ── The preference and the way out ───────────────────────────────────────────────────────
select set_config('tests.token', token::text, true) from public.claim_mail(1);
select tests.as_anon();
select is(public.stop_reply_emails(gen_random_uuid()), false, 'an unknown link does nothing');
select is(public.stop_reply_emails(current_setting('tests.token')::uuid), true, 'the link in the email works without signing in');
select tests.as_owner();
select is((select reply_emails from public.profile_settings where user_id = '11111111-1111-1111-1111-111111112100'), false, 'for that reader');
select is((select count(*)::integer from public.profile_settings where not reply_emails), 1, 'and nobody else');
select tests.authenticate_as('22222222-2222-2222-2222-222222222100');
insert into public.comments (work_id, parent_id, body) values
  ('00000000-0000-0000-0000-000000002101', '00000000-0000-0000-0000-0000000021a1', 'Placeholder reply 4');
select tests.as_owner();
select is((select count(*)::integer from private.outbox where claim is null), 0, 'no further email is prepared');
select is((select count(*)::integer from public.notifications where user_id = '11111111-1111-1111-1111-111111112100'), 4, 'the notice in the account still comes');
select tests.authenticate_as('11111111-1111-1111-1111-111111112100');
update public.profile_settings set reply_emails = true where user_id = auth.uid();
select is((select reply_emails from public.profile_settings), true, 'the reader can switch it on again');

-- ── Read and unread, one and all; ninety days ────────────────────────────────────────────
select public.mark_notifications(array(select id from public.my_notifications(null, 1)));
select is(public.unread_notifications(), 3, 'one read');
select public.mark_notifications(array(select id from public.my_notifications(null, 1)), false);
select is(public.unread_notifications(), 4, 'and unread again');
select tests.authenticate_as('22222222-2222-2222-2222-222222222100');
select public.mark_notifications();
select tests.authenticate_as('11111111-1111-1111-1111-111111112100');
select is(public.unread_notifications(), 4, 'another reader''s "all" changes nothing here');
select public.mark_notifications();
select is(public.unread_notifications(), 0, 'all read');
select tests.as_owner();
update public.notifications set created_at = now() - interval '89 days' where user_id = '11111111-1111-1111-1111-111111112100';
select tests.authenticate_as('11111111-1111-1111-1111-111111112100');
select is((select count(*)::integer from public.my_notifications()), 4, 'after 89 days still there');
select tests.as_owner();
update public.notifications set created_at = now() - interval '90 days' where user_id = '11111111-1111-1111-1111-111111112100';
select tests.authenticate_as('11111111-1111-1111-1111-111111112100');
select is((select count(*)::integer from public.my_notifications()), 0, 'after 90 days gone');
select tests.as_anon();
select throws_ok($$ select * from public.my_notifications() $$, '42501', null, 'guests have no notices');
select throws_ok($$ select 1 from public.notifications $$, '42501', null, 'nor the table');

-- ── Important mail first; giving up ──────────────────────────────────────────────────────
select tests.as_owner();
delete from private.outbox;
insert into private.outbox (kind, user_id, due_at) values ('policy', '22222222-2222-2222-2222-222222222100', now() - interval '1 hour');
select private.notify('33333333-3333-3333-3333-333333332100', 'decision', '{"level":1}', true);
select results_eq($$ select kind from public.claim_mail(1) $$, array['decision'], 'a decision is not kept waiting behind others');
update private.outbox set attempts = 6, claimed_until = now() - interval '1 second';
select is_empty($$ select pg_temp.due() $$, 'after six attempts it is given up');
select is((select count(*)::integer from private.outbox where outcome = 'failed'), 2, 'and marked as failed');
insert into private.outbox (kind, user_id, created_at) values ('decision', '22222222-2222-2222-2222-222222222100', now() - interval '3 days');
select is_empty($$ select pg_temp.due() $$, 'an old row, as after a restored backup, is never sent');
insert into private.outbox (kind, address, locale) values ('support_reply', 'guest-210@example.test', 'en');
select results_eq($$ select pg_temp.due() $$, array['support_reply:guest-210@example.test:en:0'], 'a guest is written to in their language');
delete from auth.users where id = '33333333-3333-3333-3333-333333332100';
select is((select count(*)::integer from private.outbox where user_id = '33333333-3333-3333-3333-333333332100'), 0,
  'a deleted account takes its waiting emails with it');

select * from finish();
rollback;
