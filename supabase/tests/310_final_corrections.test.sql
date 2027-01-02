-- Migration 20261230160000: unconfirmed registrations, the age before an account is used, what else has
-- to hold after a restore, and the copy outside the database. Made-up accounts and texts only.
begin;
select no_plan();
create function pg_temp.id(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-31000000' || lpad(p, 4, '0'))::uuid; $$;
select tests.create_user(pg_temp.id('a'), 'admin-310@example.test', 'Placeholder Admin');
select tests.make_admin(pg_temp.id('a'));
select tests.create_user(pg_temp.id('100' || n), 'reader-310-' || n || '@example.test', 'Placeholder Reader ' || n) from generate_series(1, 6) n;
select tests.create_work(pg_temp.id('b1'), 'placeholder-final');
select tests.create_work(pg_temp.id('b2'), 'placeholder-final-locked');
update public.works set access_level = 'protected' where id = pg_temp.id('b2');
insert into public.comments (id, work_id, user_id, body, status) values
  (pg_temp.id('c1'), pg_temp.id('b1'), pg_temp.id('1001'), 'Placeholder comment', 'approved');
select private.set_server_key(repeat('ef', 32));

-- ── 1. Registrations nobody confirmed ─────────────────────────────────────────────────────
-- 1: over · 2: a minute left · 3: confirmed, never used since · 4: signed in once · 5: an administrator
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at, email_confirmed_at, last_sign_in_at)
select pg_temp.id('200' || n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'unconfirmed-310-' || n || '@example.test',
  '{"display_name":"Placeholder","age_declared":13}', at, at, confirmed, used
from (values (1, now() - interval '30 days 1 minute', null::timestamptz, null::timestamptz), (2, now() - interval '29 days 23 hours 59 minutes', null, null),
  (3, now() - interval '9 years', now() - interval '9 years', null), (4, now() - interval '9 years', null, now() - interval '9 years'),
  (5, now() - interval '9 years', null, null)) v(n, at, confirmed, used);
select tests.make_admin(pg_temp.id('2005'));
create function pg_temp.kept() returns text language sql as $$
  select string_agg(right(id::text, 1), '' order by id) from auth.users where email like 'unconfirmed-310-%'; $$;
select is(private.retention_step('unconfirmed', false), 1, 'one is over');
select set_config('request.headers', json_build_object('x-site-key', repeat('ef', 32))::text, true);
select tests.as_anon();
select is(public.run_jobs() #>> '{retention,unconfirmed}', '1', 'the regular job counts it');
select tests.as_owner();
select is(pg_temp.kept(), '12345', 'and deletes nothing: the switch is off');
delete from private.deletion_records;
select is(private.retention_step('unconfirmed', true), 1, 'switched on: gone');
select is(pg_temp.kept(), '2345', 'only that one; a confirmed account stays, however long it is not used');
select is((select count(*)::integer from public.profiles where id = pg_temp.id('2001')), 0, 'with its profile');
select results_eq($$ select kind, id from private.deletion_records $$, $$ values ('account', pg_temp.id('2001')) $$, 'and it does not come back with a backup');

-- ── 2. The age comes first ────────────────────────────────────────────────────────────────
insert into public.policy_versions (policy, version, change, summary_en, summary_ne, text_en, text_ne, published_at, effective_at)
values ('terms', '1.0', 'first', 'Placeholder', 'Placeholder', repeat('Placeholder. ', 20), repeat('Placeholder. ', 20), now() - interval '2 days', now() - interval '1 day');
-- Made around the registration page, and one through it.
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at, email_confirmed_at)
values (pg_temp.id('3001'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'around-310@example.test', '{"display_name":"Placeholder"}', now(), now(), now()),
       (pg_temp.id('3002'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'through-310@example.test', '{"display_name":"Placeholder","age_declared":13,"terms_version":"1.0"}', now(), now(), now());
select results_eq($$ select age_due, age_declared::integer, (select count(*)::integer from public.terms_acceptances a where a.user_id = s.user_id)
  from public.profile_settings s where user_id in (pg_temp.id('3001'), pg_temp.id('3002')) order by user_id $$,
  $$ values (true, null, 0), (false, 13, 1) $$, 'without the page: no age and no accepted Terms are written down');
select is((select count(*)::integer from public.profile_settings where age_due), 1, 'nobody else is asked');
insert into private.work_access_keys (work_id, key_hash, key_version, set_at) values (pg_temp.id('b2'), extensions.crypt('placeholder-key', extensions.gen_salt('bf', 4)), 3, now());
insert into private.work_access_grants (user_id, work_id, key_version) values (pg_temp.id('3001'), pg_temp.id('b2'), 3), (pg_temp.id('3002'), pg_temp.id('b2'), 3);

select tests.authenticate_as(pg_temp.id('3001'));
select results_eq($$ select age, terms from public.reader_state() $$, $$ values (true, '1.0') $$, 'the site learns what is waiting');
select throws_ok($$ insert into public.comments (work_id, body) values (pg_temp.id('b1'), 'Placeholder') $$, 'PT412', null, 'no comment');
select throws_ok($$ insert into public.reactions (work_id, kind) values (pg_temp.id('b1'), 'loved') $$, 'PT412', null, 'no reaction');
select throws_ok($$ select public.redeem_work_key(pg_temp.id('b2'), 'placeholder-key') $$, 'PT412', null, 'no key');
select is((select count(*)::integer from public.works where id = pg_temp.id('b2') and private.can_read_work(id)), 0, 'no protected work, even with access');
select throws_ok($$ update public.profiles set display_name = 'Placeholder new' where id = auth.uid() $$, 'PT412', null, 'no other name');
select throws_ok($$ update public.profiles set avatar_path = auth.uid() || '/avatar.webp' where id = auth.uid() $$, 'PT412', null, 'no picture');
select throws_ok($$ update public.profile_settings set age_due = false $$, '42501', null, 'the question cannot be put away');
-- What never waits.
select is((select count(*)::integer from public.works where id = pg_temp.id('b1')), 1, 'public works are open');
select lives_ok($$ insert into public.comment_reports (comment_id, category) values (pg_temp.id('c1'), 'spam') $$, 'a report');
select lives_ok($$ update public.profile_settings set reply_emails = false, preferred_theme = 'dark' $$, 'emails off, preferences');
select is((select count(*)::integer from public.profiles where id = auth.uid()), 1, 'its own data');
-- The declaration.
select throws_ok($$ select public.declare_age(12) $$, '22023', null, 'not under 13');
select throws_ok($$ select public.declare_age(null) $$, '22023', null, 'not without an answer');
select lives_ok($$ select public.declare_age(13) $$, 'declared');
select results_eq($$ select age_due, age_declared::integer, age_declared_at = now() from public.profile_settings $$, $$ values (false, 13, true) $$, 'with the real time');
select throws_ok($$ insert into public.comments (work_id, body) values (pg_temp.id('b1'), 'Placeholder') $$, 'PT428', null, 'then the Terms, which nobody had shown');
select public.accept_terms('1.0');
select lives_ok($$ insert into public.comments (work_id, body) values (pg_temp.id('b1'), 'Placeholder') $$, 'then an ordinary account');
select lives_ok($$ update public.profiles set display_name = 'Placeholder new' where id = auth.uid() $$, 'with its own name');
select tests.authenticate_as(pg_temp.id('1001'));
update public.profile_settings set preferred_theme = 'light';
select tests.as_owner();
update public.profile_settings set age_declared = null, age_declared_at = null where user_id = pg_temp.id('1001');
select tests.authenticate_as(pg_temp.id('1001'));
select lives_ok($$ select public.declare_age(13) $$, 'an account from before is not asked');
select is((select age_declared from public.profile_settings), null, 'and gets no record');
select lives_ok($$ update public.profiles set display_name = 'Placeholder older' where id = auth.uid() $$, 'it goes on as it was');
select tests.as_anon();
select throws_ok($$ select public.declare_age(13) $$, '42501', null, 'nobody without an account');
select tests.as_owner();
insert into public.account_decisions (user_id, level, category, reason) values (pg_temp.id('3002'), 5, 'spam', 'Placeholder');
select tests.authenticate_as(pg_temp.id('3002'));
select lives_ok($$ update public.profiles set display_name = 'Placeholder kept' where id = auth.uid() $$, 'a suspension still says nothing about the name');
select tests.as_owner();
delete from auth.users where id in (pg_temp.id('3001'), pg_temp.id('3002')) or email like 'unconfirmed-310-%';
delete from public.terms_acceptances;

-- ── 3. What happened after the backup ─────────────────────────────────────────────────────
delete from private.deletion_records;
insert into public.comments (id, work_id, user_id, body, status) values
  (pg_temp.id('c2'), pg_temp.id('b1'), pg_temp.id('1002'), 'Placeholder two', 'approved'), (pg_temp.id('c3'), pg_temp.id('b1'), pg_temp.id('1003'), 'Placeholder three', 'approved');
-- f1: suspended in the backup, reversed later · f2: made later · f3: over since long
create function pg_temp.backup() returns void language sql as $$
  update private.site_settings set list_seq = 0, applied_seq = null, histories = histories[1:1];
  delete from public.account_decisions; delete from public.terms_acceptances; delete from private.work_access_grants; delete from public.notifications;
  insert into public.account_decisions (id, user_id, level, category, reason, made_at) values
    (pg_temp.id('f1'), pg_temp.id('1001'), 5, 'spam', 'Placeholder reason one', now() - interval '9 days');
  update public.comments set status = 'approved' where id in (pg_temp.id('c1'), pg_temp.id('c2'), pg_temp.id('c3'));
  update public.profile_settings set reply_emails = true;
  update public.profile_settings set reply_emails = false where user_id = pg_temp.id('1005');
  insert into public.terms_acceptances (user_id, version, accepted_at) values (pg_temp.id('1001'), '1.0', now() - interval '3 hours');
  update private.work_access_keys set key_hash = '$2a$placeholder', key_version = 3 where work_id = pg_temp.id('b2');
  insert into private.work_access_grants (user_id, work_id, key_version) values (pg_temp.id('1001'), pg_temp.id('b2'), 3), (pg_temp.id('1002'), pg_temp.id('b2'), 3); $$;
create function pg_temp.later() returns void language sql as $$
  update public.account_decisions set over_at = now(), over_how = 'reversed' where id = pg_temp.id('f1');
  insert into public.account_decisions (id, user_id, level, category, reason, ends_at) values
    (pg_temp.id('f2'), pg_temp.id('1002'), 4, 'harassment', 'Placeholder reason two', now() + interval '30 days');
  update public.comments set status = 'hidden' where id = pg_temp.id('c2');
  update public.profile_settings set reply_emails = false where user_id = pg_temp.id('1003');
  update public.profile_settings set reply_emails = true where user_id = pg_temp.id('1005');
  insert into public.terms_acceptances (user_id, version, accepted_at) values
    (pg_temp.id('1002'), '1.0', now() - interval '1 hour'), (pg_temp.id('1003'), '7.0', now() - interval '1 hour');
  delete from private.work_access_grants where user_id = pg_temp.id('1002'); $$;
create function pg_temp.state() returns text language sql as $$
  select concat_ws(' | ',
    (select string_agg(right(d.user_id::text, 1) || ':' || d.level || ':' || coalesce(d.over_how, 'runs') || ':' || (d.reason ~ '^Placeholder'), ' ' order by d.id) from public.account_decisions d),
    (select string_agg(right(c.id::text, 2) || ':' || c.status, ' ' order by c.id) from public.comments c),
    (select string_agg(right(s.user_id::text, 1), '' order by s.user_id) from public.profile_settings s where s.reply_emails and s.user_id::text like '%310000001%'),
    (select string_agg(right(a.user_id::text, 1) || ':' || a.version, ' ' order by a.user_id) from public.terms_acceptances a),
    (select string_agg(right(g.user_id::text, 1), '' order by g.user_id) from private.work_access_grants g),
    (select k.key_version || ':' || (k.key_hash is not null) from private.work_access_keys k)); $$;

select pg_temp.backup();
select pg_temp.later();
select private.recovery_close('source');
create temp table list as select private.deletion_list() as l, pg_temp.state() as state;
select is((select l -> 'final' from list), 'true'::jsonb, 'closed first: the last list of the old database');
select ok((select l::text !~* 'placeholder|example|reader' from list), 'no name, address, text or reason');
select lives_ok($$ select private.recovery_open() $$, 'the old database opens again when the move is given up');

-- The older backup.
select pg_temp.backup();
select private.recovery_close();
select throws_ok($$ select private.recovery_reapply((select l - 'silent' from list)) $$, '22023', null, 'a list with something missing is refused');
select is((select private.recovery_reapply(l) from list), '{"account": 0, "comment": 0, "reaction": 0, "request": 0, "decisions_changed": 1,
  "decisions_added": 1, "comments_hidden": 1, "terms_added": 1, "keys_withdrawn": 0, "grants_ended": 1, "emails_corrected": 2, "works_gone": 0,
  "works_withdrawn": 0, "works_protected": 0, "works_older": 0, "chapters_withdrawn": 0, "collections_withdrawn": 0, "policies_missing": 0,
  "policies_withdrawn": 0, "requests_reopened": 0, "requests_corrected": 0, "held": 0, "deleting_was_on": false}', 'what had changed');
select is(pg_temp.state(), '1:5:reversed:true 2:4:runs:false | c1:approved c2:hidden c3:approved | 12456 | 1:1.0 2:1.0 | 1 | 3:true',
  'as it stood last; only the new reason is lost, and no acceptance is made up for a version this database does not know');
select is(private.restriction(pg_temp.id('1002')), 4::smallint, 'the later suspension holds');
select is(private.restriction(pg_temp.id('1001')), null, 'the one that was reversed does not');
select is((select accepted_at from public.terms_acceptances where user_id = pg_temp.id('1002')), now() - interval '1 hour', 'accepted at the real time');
select is((select count(*)::integer from public.notifications), 0, 'nobody has to be told anything');
select is((select count(*)::integer from private.outbox where done_at is null), 0, 'and no email goes out');
select lives_ok($$ select private.recovery_open() $$, 'and it opens');

-- The old database is lost: only a copy of the list from while it was in use.
select pg_temp.backup();
select private.recovery_close();
update list set l = jsonb_set(l, '{final}', 'false');
update list set l = l || jsonb_build_object('sum', private.list_sum(l));
select is((select private.recovery_reapply(l, true) ->> 'emails_off' from list), '4', 'reply emails: a notice for those who had them on');
select is((select count(*)::integer from public.profile_settings where reply_emails), 0, 'off for everybody');
select results_eq($$ select right(user_id::text, 1), kind from public.notifications order by 1 $$, $$ values ('1', 'emails_off'), ('2', 'emails_off'), ('4', 'emails_off'), ('6', 'emails_off') $$,
  'not for whoever had switched them off themselves, nor for the author');
select throws_ok($$ select private.recovery_open() $$, '55000', null, 'it does not open by itself');
select lives_ok($$ select private.recovery_open(true) $$, 'only when somebody says that the old one is lost');
select tests.authenticate_as(pg_temp.id('1004'));
select lives_ok($$ update public.profile_settings set reply_emails = true $$, 'and each reader may switch them on again');
select tests.as_owner();

-- A key that was changed or withdrawn after the backup.
select pg_temp.backup();
update list set l = jsonb_set(l, '{keys}', jsonb_build_array(jsonb_build_array(pg_temp.id('b2'), 4, true)));
update list set l = l || jsonb_build_object('sum', private.list_sum(l));
select private.recovery_close();
select private.recovery_reapply(l, true) from list;
select is((select key_version || ':' || (key_hash is null) from private.work_access_keys), '4:true', 'the old key opens nothing any more');

-- ── 4. The files are lost as well ─────────────────────────────────────────────────────────
insert into private.support_requests (id, ref, user_id, locale, category, priority, status, words, confirmed_at, closed_at, resolved_at) values
  (pg_temp.id('91'), 'GAU-2020-31001', pg_temp.id('1001'), 'en', 'other', 'normal', 'review', '\x00', now(), null, null),
  (pg_temp.id('92'), 'GAU-2020-31002', pg_temp.id('1001'), 'en', 'other', 'normal', 'closed', '\x00', now(), now(), now());
insert into private.support_messages (id, request_id, from_author, body) select pg_temp.id('e' || n), pg_temp.id('9' || n), false, 'Placeholder message' from generate_series(1, 2) n;
insert into private.support_files (request_id, message_id, bytes, width, height, stored_at) select pg_temp.id('9' || n), pg_temp.id('e' || n), 1, 1, 1, now() from generate_series(1, 2) n;
update public.profiles set avatar_path = id || '/avatar.webp' where id = pg_temp.id('1001');
select is(private.recovery_files_lost(), '{"pictures": 1, "requests": ["GAU-2020-31001"]}', 'one picture, one open request to ask again');
select is((select count(*)::integer from private.support_files) + (select count(*)::integer from private.file_removals)
  + (select count(*)::integer from public.profiles where avatar_path is not null), 0, 'nothing points to a file that is not there');
select is((select count(*)::integer from private.support_messages where body = 'Placeholder message'), 2, 'the words stay');
select private.recovery_open(true);
select throws_ok($$ select private.recovery_files_lost() $$, '55000', null, 'never on a database in use');

-- ── 5. The copy outside ───────────────────────────────────────────────────────────────────
select set_config('request.headers', '{}', true);
select tests.as_anon();
select throws_ok($$ select public.recovery_copy() $$, '42501', null, 'not without the server''s key');
select throws_ok($$ select public.recovery_copied(gen_random_uuid(), 1, repeat('a', 64)) $$, '42501', null, 'nor the note about it');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select throws_ok($$ select public.recovery_copy() $$, '42501', null, 'not in a browser, not even the author''s');
select tests.as_anon();
select set_config('request.headers', json_build_object('x-site-key', repeat('ef', 32))::text, true);
create temp table copy as select public.recovery_copy() as c;
select is((select c #>> '{list,format}' from copy), 'gauruh-deletions', 'the site''s server gets the list');
select is((select c #> '{list,final}' from copy), 'false'::jsonb, 'which is not final');
select ok((select public.recovery_copied((c #>> '{list,histories,-1}')::uuid, (c ->> 'seq')::bigint, c ->> 'sha256') from copy), 'and notes that it arrived');
select is(public.recovery_copy(), null, 'nothing new: nothing to send');
select tests.as_owner();
update public.profile_settings set reply_emails = true where user_id = pg_temp.id('1004');
select isnt(private.recovery_copy(), null, 'a change is sent again');
update public.profile_settings set reply_emails = false where user_id = pg_temp.id('1004');
select isnt(private.recovery_copy(), null, 'as before, but nobody said that the one in between arrived: sent again');
update private.site_settings set copy_seq = list_seq;
select is(private.recovery_copy(), null, 'the newest number has arrived: nothing to send');
update private.site_settings set copied_at = now() - interval '25 hours';
select isnt(private.recovery_copy(), null, 'and once a day in any case');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select ok(public.backup_state() ->> 'list' is not null, 'the Studio shows when');
select throws_ok($$ select private.recovery_files_lost() $$, '42501', null, 'recovery is not for the API');
select throws_ok($$ select private.recovery_close('source') $$, '42501', null, 'none of it');
select tests.as_owner();
select * from finish();
rollback;
