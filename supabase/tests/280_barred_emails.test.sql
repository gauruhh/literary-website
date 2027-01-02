-- Migration 20261230130000: the address of a permanently suspended account that was deleted.
-- Made-up accounts and a made-up key only.
begin;
select no_plan();
create function pg_temp.id(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-28000000' || lpad(p, 4, '0'))::uuid; $$;
select tests.create_user(pg_temp.id('a'), 'admin-280@example.test', 'Placeholder Admin');
select tests.make_admin(pg_temp.id('a'));
select tests.create_user(pg_temp.id('100' || n), 'reader-280-' || n || '@example.test', 'Placeholder Reader ' || n)
from generate_series(1, 9) n;
grant usage on schema private to authenticated, anon;
select private.set_server_key(repeat('cd', 32));
delete from private.outbox;
create function pg_temp.site(p boolean) returns void language sql as $$
  select set_config('request.headers', case when p then json_build_object('x-site-key', repeat('cd', 32))::text else '{}' end, true); $$;
create function pg_temp.mails() returns integer language sql security definer as $$
  select count(*)::integer from private.outbox where kind = 'registration_refused'; $$;
create function pg_temp.suspend(p text, p_level integer default 5) returns void language sql as $$
  insert into public.account_decisions (id, user_id, level, category, reason, ends_at)
  values (gen_random_uuid(), pg_temp.id(p), p_level, 'spam', 'Placeholder', private.level_end(p_level, now())); $$;

-- ── 1. Without a key: off ─────────────────────────────────────────────────────────────────
select pg_temp.suspend('1001');
delete from auth.users where id = pg_temp.id('1001');
select is((select count(*)::integer from private.barred_emails), 0, 'nothing is kept before the owner sets the key');
select pg_temp.site(true);
select tests.as_anon();
select is(public.refuse_registration('reader-280-1@example.test', 'en'), false, 'and nobody is refused');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select results_eq($$ select ready, active from public.barred_state() $$, $$ values (false, 0) $$, 'the Studio says so');

-- ── 2. With it ────────────────────────────────────────────────────────────────────────────
select tests.as_owner();
select vault.create_secret(repeat('1f', 32), 'email_mark_key');
select pg_temp.suspend('1002');
select pg_temp.suspend('1003', 4);
delete from auth.users where id in (pg_temp.id('1002'), pg_temp.id('1003'), pg_temp.id('1004'));
select is((select count(*)::integer from private.barred_emails), 1, 'only for a permanent suspension');
select ok((select expires_at = now() + interval '12 months' from private.barred_emails), '12 months from the deletion');
select is((select mark from private.barred_emails), extensions.hmac('reader-280-2@example.test', decode(repeat('1f', 32), 'hex'), 'sha256'), 'made with the key');
select isnt((select mark from private.barred_emails), extensions.digest('reader-280-2@example.test', 'sha256'), 'not a plain fingerprint');
select ok((select row_to_json(b)::text !~* 'reader|example' from private.barred_emails b), 'the address is not there');

-- ── 3. Registering ────────────────────────────────────────────────────────────────────────
select pg_temp.site(false);
select tests.as_anon();
select throws_ok($$ select public.refuse_registration('reader-280-2@example.test', 'en') $$, '42501', null, 'only the site''s server may ask');
select throws_ok($$ select * from private.barred_emails $$, '42501', null, 'the marks are closed');
select throws_ok($$ select private.email_mark('reader-280-2@example.test') $$, '42501', null, 'and nobody can make one');
select throws_ok($$ select private.is_barred('\x00') $$, '42501', null, 'or ask about one');
select pg_temp.site(true);
select is(public.refuse_registration(' Reader-280-2@Example.test ', 'en'), true, 'refused, however it is written');
select is(pg_temp.mails(), 1, 'the owner of the mailbox is told');
select is(public.refuse_registration('reader-280-2@example.test', 'ne'), true, 'and again');
select is(pg_temp.mails(), 1, 'but written to once a day');
select is(public.refuse_registration('somebody-else@example.test', 'ne'), false, 'others are not');
select is(pg_temp.mails(), 1, 'nor written to');

-- Around the site: an account that is suspended from its start.
select tests.as_owner();
select tests.create_user(pg_temp.id('2001'), 'reader-280-2@example.test', 'Placeholder Again');
select tests.create_work(pg_temp.id('b1'), 'placeholder-barred');
select is(private.restriction(pg_temp.id('2001'))::integer, 5, 'suspended');
select tests.authenticate_as(pg_temp.id('2001'));
select throws_ok($$ insert into public.comments (work_id, body) values (pg_temp.id('b1'), 'Placeholder') $$, 'PT403', null, 'it cannot comment');
select tests.as_owner();
select throws_ok($$ update auth.users set email = 'fresh@example.test' where id = pg_temp.id('2001') $$, '42501', null, 'or move to another address');
select throws_ok($$ update auth.users set email = 'reader-280-2@example.test' where id = pg_temp.id('1005') $$, '42501', null, 'nor can another account take it');
select lives_ok($$ update auth.users set email = 'reader-280-5b@example.test' where id = pg_temp.id('1005') $$, 'an ordinary change is possible');
select lives_ok($$ update auth.users set updated_at = now(), email = email where id = pg_temp.id('2001') $$, 'and signing in and resetting a password');
-- Deleting that one does not begin new 12 months.
update private.barred_emails set expires_at = now() + interval '1 month';
delete from auth.users where id = pg_temp.id('2001');
select ok((select expires_at = now() + interval '1 month' from private.barred_emails), 'the time does not start again');

-- ── 4. Its end ────────────────────────────────────────────────────────────────────────────
select tests.create_user(pg_temp.id('2002'), 'reader-280-2@example.test', 'Placeholder Again');
update private.barred_emails set expires_at = now();
select is(private.restriction(pg_temp.id('2002')), null, 'after 12 months it is an ordinary account');
select tests.as_anon();
select is(public.refuse_registration('reader-280-2@example.test', 'en'), false, 'and the address is free');
select tests.as_owner();
select is(private.retention_step('barred', false), 1, 'due');
select is(private.retention_step('barred', true), 1, 'and deleted');
select is((select count(*)::integer from private.barred_accounts), 0, 'with what pointed at it');

-- The administrator takes it back for an address.
select pg_temp.suspend('1006');
delete from auth.users where id = pg_temp.id('1006');
select tests.authenticate_as(pg_temp.id('1007'));
select throws_ok($$ select public.allow_email('reader-280-6@example.test') $$, '42501', null, 'not a reader');
select throws_ok($$ select * from public.barred_state() $$, '42501', null, 'who does not see the number either');
select tests.authenticate_as(pg_temp.id('a'));
select throws_ok($$ select public.allow_email('reader-280-6@example.test') $$, '42501', null, 'nor without the second step');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select results_eq($$ select ready, active from public.barred_state() $$, $$ values (true, 1) $$, 'one');
select is(public.allow_email('nobody@example.test'), false, 'the author learns whether there was one');
select is(public.allow_email('Reader-280-6@example.test'), true, 'and lifts it');
select tests.as_owner();
select ok((select meta::text !~* 'example' from public.audit_log where action = 'account.email_allowed' limit 1), 'the address is not in the log');
select tests.create_user(pg_temp.id('2003'), 'reader-280-6@example.test', 'Placeholder Back');
select is(private.restriction(pg_temp.id('2003')), null, 'the address can register again');

-- A suspension that was overturned leaves nothing behind.
select pg_temp.suspend('1008');
select tests.as_owner();
insert into private.barred_emails (mark, expires_at) values (private.email_mark('reader-280-8@example.test'), now() + interval '1 year');
update public.account_decisions set over_at = now(), over_how = 'reversed' where user_id = pg_temp.id('1008');
select is((select count(*)::integer from private.barred_emails), 0, 'overturned: the mark goes');
delete from auth.users where id = pg_temp.id('1008');
select is((select count(*)::integer from private.barred_emails), 0, 'and none is made later');
select * from finish();
rollback;
