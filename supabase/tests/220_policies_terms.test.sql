-- Migration 20261228130000_policies_terms: published versions stay as they were, 14 days of notice,
-- acceptance of the Terms and what waits for it. Made-up texts and accounts only.
begin;
select no_plan();

select tests.create_user('aaaaaaaa-0000-0000-0000-000000002200', 'admin-220@example.test', 'Placeholder Admin');
select tests.make_admin('aaaaaaaa-0000-0000-0000-000000002200');
select tests.create_user('11111111-1111-1111-1111-111111112200', 'reader-220a@example.test', 'Placeholder Reader A');
select tests.create_user('22222222-2222-2222-2222-222222222200', 'reader-220b@example.test', 'Placeholder Reader B');
select tests.create_work('00000000-0000-0000-0000-000000002201', 'placeholder-terms');
select tests.create_work('00000000-0000-0000-0000-000000002202', 'placeholder-terms-locked');
update public.works set access_level = 'protected' where slug = 'placeholder-terms-locked';
insert into private.work_access_keys (work_id, key_hash, key_version)
  values ('00000000-0000-0000-0000-000000002202', extensions.crypt('placeholder key 1', extensions.gen_salt('bf', 4)), 1);
insert into private.work_access_grants (user_id, work_id, key_version)
  values ('11111111-1111-1111-1111-111111112200', '00000000-0000-0000-0000-000000002202', 1);

create function pg_temp.publish(p text, v text, c text, days numeric, urgent text default null) returns void language sql as $$
  select public.publish_policy(p, v, c, now() + days * interval '1 day', 'Placeholder summary', 'नमुना सारांश',
    repeat('Placeholder text. ', 10) || v, repeat('नमुना पाठ। ', 12) || v, urgent); $$;
-- Moves everything published into the past (the published rows cannot be changed otherwise).
create function pg_temp.days(p integer) returns void language plpgsql as $$
begin
  alter table public.policy_versions disable trigger policy_versions_keep;
  update public.policy_versions set published_at = published_at - p * interval '1 day',
         effective_at = effective_at - p * interval '1 day';
  alter table public.policy_versions enable trigger policy_versions_keep;
end $$;

-- ── Before the first version ─────────────────────────────────────────────────────────────
select tests.authenticate_as('11111111-1111-1111-1111-111111112200');
select is((select terms from public.reader_state()), null, 'nothing to accept while nothing is published');
insert into public.comments (id, work_id, body) values
  ('00000000-0000-0000-0000-0000000022a1', '00000000-0000-0000-0000-000000002201', 'Placeholder comment');
select lives_ok($$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-000000002201', 'loved') $$, 'readers take part as before');
select throws_ok($$ select pg_temp.publish('terms', '1.0', 'first', 0) $$, '42501', null, 'a reader cannot publish a policy');
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000002200', 'aal1');
select throws_ok($$ select pg_temp.publish('terms', '1.0', 'first', 0) $$, '42501', null, 'nor the administrator without the second factor');

-- ── The first version, and small corrections ─────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000002200', 'aal2');
select throws_ok($$ select pg_temp.publish('terms', '1.0', 'significant', 20) $$, '22023', null, 'the first version is the first');
select pg_temp.publish('terms', '1.0', 'first', 0);
select pg_temp.publish('privacy', '1.0', 'first', 0);
select tests.as_owner();
select is((select count(*)::integer from public.notifications), 0, 'the first version sends no notices');
select throws_ok($$ update public.policy_versions set text_en = repeat('x', 200) $$, '42501', null, 'a published text cannot be changed');
select throws_ok($$ delete from public.policy_versions $$, '42501', null, 'or removed once it applies');
select tests.authenticate_as('11111111-1111-1111-1111-111111112200');
select is((select terms from public.reader_state()), '1.0', 'readers from before are asked for the first version');
select throws_ok($$ insert into public.comments (work_id, body) values ('00000000-0000-0000-0000-000000002201', 'Placeholder two') $$, 'PT428', null, 'no comment before that');
select throws_ok($$ update public.comments set body = 'Placeholder changed' $$, 'PT428', null, 'no edited comment');
select throws_ok($$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-000000002201', 'beautiful') $$, 'PT428', null, 'no reaction');
select throws_ok($$ select public.redeem_work_key('00000000-0000-0000-0000-000000002202', 'placeholder key 1') $$, 'PT428', null, 'no unlocking');
select is((select count(*)::integer from public.works where slug = 'placeholder-terms'), 1, 'public works stay open');
select is((select count(*)::integer from public.works where slug = 'placeholder-terms-locked'), 0, 'a protected one waits');
select lives_ok($$ delete from public.reactions $$, 'what is one''s own can be removed');
select lives_ok($$ select * from public.my_notifications() $$, 'notices can be read');
select throws_ok($$ select public.accept_terms('0.9') $$, 'PT409', null, 'only the version in force can be accepted');
select throws_ok($$ insert into public.terms_acceptances (user_id, version) values (auth.uid(), '1.0') $$, '42501', null, 'not written directly');
select public.accept_terms('1.0');
select public.accept_terms('1.0');
select is((select count(*)::integer from public.terms_acceptances), 1, 'accepted once');
select is((select terms from public.reader_state()), null, 'nothing is waiting any more');
select is((select count(*)::integer from public.works where slug = 'placeholder-terms-locked'), 1, 'and the protected work is back');
select lives_ok($$ insert into public.comments (work_id, body) values ('00000000-0000-0000-0000-000000002201', 'Placeholder two') $$, 'and comments');
select tests.authenticate_as('22222222-2222-2222-2222-222222222200');
select is((select count(*)::integer from public.terms_acceptances), 0, 'nobody sees another reader''s record');
select columns_are('public', 'terms_acceptances', array['user_id', 'version', 'accepted_at'], 'account, version, time; nothing else');
select tests.as_owner();
-- The registration page says which version it showed (migration 32; all cases: 320).
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at, email_confirmed_at) values
  ('33333333-3333-3333-3333-333333332200', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'reader-220c@example.test', '{"display_name":"Placeholder Reader C","age_declared":13,"terms_version":"1.0"}', now(), now(), now());
select is((select version from public.terms_acceptances where user_id = '33333333-3333-3333-3333-333333332200'), '1.0', 'registering accepts the version in force, which was shown');
select pg_temp.days(30);
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000002200', 'aal2');
select is((select terms from public.reader_state()), null, 'the administrator is not asked');
select pg_temp.publish('terms', '1.1', 'minor', 40);
select is((select effective_at from public.policy_versions where version = '1.1'), now(), 'a small correction applies at once');
select tests.authenticate_as('11111111-1111-1111-1111-111111112200');
select is((select terms from public.reader_state()), null, 'and asks for nothing');
select is(public.unread_notifications(), 0, 'and tells nobody');
select tests.as_owner();
select pg_temp.days(30);

-- ── A significant change: 14 days, notices, then acceptance ──────────────────────────────
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000002200', 'aal2');
select throws_ok($$ select pg_temp.publish('terms', '2.0', 'significant', 13.9) $$, '23514', null, 'less than 14 days is refused');
select throws_ok($$ select pg_temp.publish('terms', '1.1', 'significant', 14) $$, '22023', null, 'the number must go up');
select throws_ok($$ select pg_temp.publish('terms', '1.0', 'significant', 14) $$, '22023', null, 'and never repeat');
select pg_temp.publish('terms', '2.0', 'significant', 14);
select throws_ok($$ select pg_temp.publish('terms', '2.1', 'minor', 0) $$, '22023', null, 'nothing overtakes an announced version');
select tests.as_owner();
select results_eq($$ select count(*)::integer, count(distinct user_id)::integer from public.notifications where kind = 'policy' $$,
  $$ values (3, 3) $$, 'every reader gets one notice, not the administrator');
select is((select count(*)::integer from private.outbox where kind = 'policy' and due_at <= now()), 3, 'and one email');
select tests.authenticate_as('11111111-1111-1111-1111-111111112200');
select is((select terms from public.reader_state()), null, 'before it applies nothing is asked');
select throws_ok($$ select public.accept_terms('2.0') $$, 'PT409', null, 'nor accepted ahead');
select tests.as_owner();
savepoint announced;
select pg_temp.days(14);
select tests.authenticate_as('11111111-1111-1111-1111-111111112200');
select is((select terms from public.reader_state()), '2.0', 'after 14 days it is asked for, in a session that was open all along');
select throws_ok($$ insert into public.comments (work_id, body) values ('00000000-0000-0000-0000-000000002201', 'Placeholder three') $$, 'PT428', null, 'and comments wait');
select public.accept_terms('2.0');
select is((select count(*)::integer from public.terms_acceptances), 2, 'the earlier acceptance stays in the history');
select is((select count(*)::integer from public.policy_versions where policy = 'terms'), 3, 'and every version can still be read');
select tests.as_owner();
select is(private.reader_can_read('11111111-1111-1111-1111-111111112200', '00000000-0000-0000-0000-000000002202'), true, 'the email queue follows the same rule: accepted');
insert into private.work_access_grants (user_id, work_id, key_version) values ('22222222-2222-2222-2222-222222222200', '00000000-0000-0000-0000-000000002202', 1);
select is(private.reader_can_read('22222222-2222-2222-2222-222222222200', '00000000-0000-0000-0000-000000002202'), false, 'and not accepted');
delete from auth.users where id = '11111111-1111-1111-1111-111111112200';
select is((select count(*)::integer from public.terms_acceptances where user_id = '11111111-1111-1111-1111-111111112200'), 0, 'deleting the account deletes the records');
rollback to announced;

select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000002200', 'aal2');
select public.withdraw_policy('terms', '2.0');
select tests.as_owner();
select results_eq($$ select (select count(*)::integer from public.notifications), (select count(*)::integer from private.outbox) $$,
  $$ values (0, 0) $$, 'a version withdrawn in time takes its notices and emails with it');
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000002200', 'aal2');
select throws_ok($$ select public.withdraw_policy('terms', '1.1') $$, '22023', null, 'one that applies cannot be withdrawn');
select pg_temp.publish('terms', '2.0', 'significant', 0, 'Placeholder urgent reason');
select tests.authenticate_as('11111111-1111-1111-1111-111111112200');
select is((select terms from public.reader_state()), '2.0', 'with an urgent reason it applies at once');
select tests.as_anon();
select is((select count(*)::integer from public.policy_versions), 4, 'guests can read every published version');
select throws_ok($$ select public.accept_terms('2.0') $$, '42501', null, 'but accept nothing');
select throws_ok($$ select * from public.reader_state() $$, '42501', null, 'and have no state');

select * from finish();
rollback;
