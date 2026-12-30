-- Migration 20261230170000: the corrections after the independent review of 2026-12-30, one section for
-- each finding that is about the database. Made-up accounts, works and texts only.
begin;
select no_plan();
create function pg_temp.id(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-32000000' || lpad(p, 4, '0'))::uuid; $$;
select tests.create_user(pg_temp.id('a'), 'admin-320@example.test', 'Placeholder Admin');
select tests.make_admin(pg_temp.id('a'));
select tests.create_user(pg_temp.id('100' || n), 'reader-320-' || n || '@example.test', 'Placeholder Reader ' || n) from generate_series(1, 4) n;
select tests.create_work(pg_temp.id('b' || n), 'placeholder-320-' || n) from generate_series(1, 7) n;
select private.set_server_key(repeat('ef', 32));
select set_config('request.headers', json_build_object('x-site-key', repeat('ef', 32))::text, true);
-- What a restored backup says about the lists: it is older than every one of them.
create function pg_temp.as_backup() returns void language sql as $$
  update private.site_settings set list_seq = 0, applied_seq = null, histories = histories[1:1]; $$;
create function pg_temp.code(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'done';
exception when others then
  return sqlstate || ' ' || sqlerrm;
end; $$;

-- ── Finding 2: copies on their way at the same time ───────────────────────────────────────
create temp table a as select private.recovery_copy() as c;
insert into private.deletion_records (kind, id) values ('comment', pg_temp.id('c9'));
create temp table b as select private.recovery_copy() as c;
select ok((select b.c ->> 'seq' from b)::bigint > (select a.c ->> 'seq' from a)::bigint, 'the later list has the higher number');
select private.recovery_copied((c ->> 'seq')::bigint, c ->> 'sha256') from b;
select private.recovery_copied((c ->> 'seq')::bigint, c ->> 'sha256') from a;
select is((select encode(copy_sha256, 'hex') from private.site_settings), (select c ->> 'sha256' from b), 'the older one arrives last: the note stays with the newer');
select private.recovery_copied(99999, repeat('a', 64));
select is((select copy_seq from private.site_settings), (select (c ->> 'seq')::bigint from b), 'a number that was never given out is not noted');
select is(private.recovery_copy(), null, 'nothing new');
delete from private.deletion_records;
create temp table c as select private.recovery_copy() as c;
insert into private.deletion_records (kind, id, deleted_at) select r ->> 0, (r ->> 1)::uuid, (r ->> 2)::timestamptz
from b, jsonb_array_elements(c #> '{list,records}') r;
select isnt(private.recovery_copy(), null, 'as in the last copy, but the one between may have arrived: sent again');
delete from private.deletion_records;

-- ── Finding 3: the wrong list ─────────────────────────────────────────────────────────────
select private.recovery_close('source');
create temp table list as select private.deletion_list() as l;
select private.recovery_open();
-- Changed, and its sum worked out again: what is refused then is refused for its own reason.
create function pg_temp.whole(l jsonb) returns jsonb language sql as $$ select l || jsonb_build_object('sum', private.list_sum(l)); $$;
create function pg_temp.with_list(p_change jsonb, p_lost boolean default false) returns text language sql as $$
  select pg_temp.code(format('select private.recovery_reapply(%L::jsonb, %L)', (select pg_temp.whole(l || p_change) from list), p_lost)); $$;
select pg_temp.as_backup();
select private.recovery_close();
select is(pg_temp.with_list(jsonb_build_object('histories', jsonb_build_array(gen_random_uuid()))), '22023 This list belongs to another database than the backup.', 'another project''s');
update private.site_settings set list_seq = (select (l ->> 'seq')::bigint from list);
select is(pg_temp.with_list('{}'), '22023 This list is older than the restored data. Use the newest one.', 'one that was there before the backup, whatever the clocks say');
select pg_temp.as_backup();
select matches(pg_temp.with_list('{"version": 1}'), '^22023 This list was written by a database without migration 32', 'of an earlier version: a clear stop');
select matches(pg_temp.with_list('{"version": 2}'), '^22023 This list was written by a database without migration 32', 'nor version 2');
select matches(pg_temp.with_list('{"version": 4}'), '^22023 This list has a version', 'nor a later one');
select is(pg_temp.with_list(p), '22023 ' || m, 'damaged: ' || left(p::text, 60)) from (values
  ('{"format": "other"}'::jsonb, 'This is not a list of deletions.'), ('{"seq": "7"}', 'This list is not complete.'), ('{"final": "true"}', 'This list is not complete.'),
  ('{"works": null}', 'This list is not complete.'), ('{"records": [["comment"]]}', 'This list is damaged.'), ('{"silent": [7]}', 'This list is damaged.'),
  ('{"grants": [["00000000-0000-4000-8000-320000001001", null, 1]]}', 'This list is damaged.'),
  ('{"works": [["00000000-0000-4000-8000-3200000000b1", "secret", false, "public", 1]]}', 'This list is damaged.'),
  ('{"works": [["00000000-0000-4000-8000-3200000000b1", "published", false, "open", 1]]}', 'This list is damaged.'),
  ('{"chapters": [["00000000-0000-4000-8000-3200000000b1", "published", "no"]]}', 'This list is damaged.')) v(p, m);
select matches(pg_temp.with_list('{"works": [["not a number", "published", false, "public", 1]]}'), '^22P02', 'nor something that is no number');
-- The right shape, number and origin, but one entry is gone, or one was added.
select is(private.list_fault(l || jsonb_build_object('silent', jsonb_build_array(gen_random_uuid()))), 'This list is not as it was written: something was changed or is missing.', 'an entry more') from list;
select is(pg_temp.code(format('select private.recovery_reapply(%L::jsonb)', jsonb_set(l, '{works}', (l -> 'works') - 0))), '22023 This list is not as it was written: something was changed or is missing.', 'an entry less: that work would not be known') from list;
select is(private.list_fault(l - 'sum'), 'This list is not as it was written: something was changed or is missing.', 'without its sum') from list;
select is(private.list_fault(l), null, 'as it was written') from list;
select is((select reconciled_at from private.site_settings), null, 'none of them counts as applied');
select matches(pg_temp.code('select private.recovery_open(true)'), '^55000', 'and it stays closed');
select is(pg_temp.with_list('{}'), 'done', 'the right one is accepted');
select is(pg_temp.with_list('{}'), 'done', 'twice as well');
select is(pg_temp.with_list(jsonb_build_object('seq', (select (l ->> 'seq')::bigint - 1 from list))), '22023 This list is older than the restored data. Use the newest one.', 'but not an older one after it');
select lives_ok($$ select private.recovery_open() $$, 'it opens');
select results_eq($$ select cardinality(histories), histories[1]::text = (select l #>> '{histories,0}' from list), list_seq >= (select (l ->> 'seq')::bigint from list) from private.site_settings $$,
  $$ values (2, true, true) $$, 'with a history of its own, and its next list has a higher number');
select ok((select pg_temp.with_list('{}') like '55000%'), 'and never on a database in use');
-- The old database still runs somewhere and writes lists of its own.
create temp table old_db as select l || jsonb_build_object('seq', 500) as l from list;
select private.recovery_close();
select is(pg_temp.code(format('select private.recovery_reapply(%L::jsonb, true)', (select pg_temp.whole(l) from old_db))), '22023 This list belongs to another database than the backup.', 'they do not fit a backup of the new one');
update private.site_settings set closed_at = null, closed_as = null; grant usage on schema public to public, anon, authenticated;

-- ── Finding 4: what is public ─────────────────────────────────────────────────────────────
-- In the backup everything is public. Then: b1 withdrawn, b2 protected, b3 deleted for good with a
-- comment, b4 in the Trash, b5 published again with other words, b6 one chapter withdrawn and one deleted, b7 as it was.
create function pg_temp.works_backup() returns void language sql as $$
  update public.works set status = 'published', deleted_at = null, access_level = 'public', published_version = 1 where slug like 'placeholder-320-%';
  insert into public.work_sections (id, work_id, position, slug, status, title, published_doc, published_at)
  select pg_temp.id('5' || n), pg_temp.id('b6'), n, 'placeholder-' || n, 'published', 'Placeholder', '{"type":"doc","content":[]}', now() from generate_series(1, 3) n
  on conflict (id) do update set status = 'published', deleted_at = null;
  insert into public.collections (id, kind, status, slug, lang, title, published_at)
  select pg_temp.id('6' || n), 'collection', 'published', 'placeholder-320-c' || n, 'en', 'Placeholder', now() from generate_series(1, 2) n
  on conflict (id) do update set status = 'published';
  insert into public.comments (id, work_id, user_id, body, status) values
    (pg_temp.id('c3'), pg_temp.id('b3'), pg_temp.id('1001'), 'Placeholder three', 'approved'), (pg_temp.id('c7'), pg_temp.id('b7'), pg_temp.id('1001'), 'Placeholder seven', 'approved') on conflict do nothing;
  insert into public.reactions (work_id, user_id, kind, shown_as) values (pg_temp.id('b3'), pg_temp.id('1001'), 'loved', null) on conflict do nothing; $$;
select pg_temp.works_backup();
create temp table manuscript as select w.published_doc, d.doc from public.works w left join public.work_drafts d on d.work_id = w.id where w.id = pg_temp.id('b3');
update public.works set status = 'draft' where id = pg_temp.id('b1');
update public.works set access_level = 'protected' where id = pg_temp.id('b2');
update public.works set status = 'draft', deleted_at = now() where id = pg_temp.id('b4');
update public.works set published_version = 2 where id = pg_temp.id('b5');
update public.work_sections set status = 'draft' where id = pg_temp.id('51');
delete from public.work_sections where id = pg_temp.id('52');
update public.collections set status = 'draft' where id = pg_temp.id('61');
-- For the test the row of b3 stays, only its line is taken out: the backup brings the same row back.
select private.recovery_close('source');
update list set l = private.deletion_list();
update list set l = jsonb_set(l, '{works}', (select jsonb_agg(x) from jsonb_array_elements(l -> 'works') x where x ->> 0 <> pg_temp.id('b3')::text));
update list set l = pg_temp.whole(l);
select private.recovery_open();
select ok((select l::text !~* 'placeholder|example' from list), 'the list has no title, name or text');
select pg_temp.works_backup();
select pg_temp.as_backup();
select private.recovery_close();
create temp table answer as select private.recovery_reapply(l) as r from list;
select is((select jsonb_object_agg(k, v) from answer, jsonb_each(r) x(k, v) where k ~ 'works|chapters|collections'),
  '{"works_gone": 1, "works_withdrawn": 2, "works_protected": 1, "works_older": 1, "chapters_withdrawn": 2, "collections_withdrawn": 1}', 'what was put right');
select private.recovery_open();
select tests.as_anon();
select is((select string_agg(right(slug, 1), '' order by slug) from public.works where slug like 'placeholder-320-%'), '567', 'a visitor sees only what was public at the end');
select is((select count(*)::integer from public.comments where work_id = pg_temp.id('b3')), 0, 'no comment of the deleted work');
select is((select count(*)::integer from public.comments where id = pg_temp.id('c7')), 1, 'the others are there');
select is((select string_agg(right(id::text, 2), ',') from public.work_sections where work_id = pg_temp.id('b6')), '53', 'the chapters as well');
select is((select string_agg(right(id::text, 2), ',') from public.collections where slug like 'placeholder-320-%'), '62', 'and the collections');
select tests.as_owner();
select results_eq($$ select w.published_doc, d.doc from public.works w left join public.work_drafts d on d.work_id = w.id where w.id = pg_temp.id('b3') $$,
  $$ select * from manuscript $$, 'no manuscript is deleted: the work is in the Trash');
select ok((select deleted_at is not null and status = 'draft' from public.works where id = pg_temp.id('b3')), 'where the author finds it');
select is((select count(*)::integer from public.comments where id = pg_temp.id('c3')) + (select count(*)::integer from public.reactions where work_id = pg_temp.id('b3')), 0,
  'what readers wrote there went with it, so bringing the work back does not bring them back');
select ok((select deleted_at is not null from public.work_sections where id = pg_temp.id('52')), 'a deleted chapter is in the Trash too');
-- What the backup keeps closed is never opened by a list.
update public.works set status = 'draft' where id = pg_temp.id('b7');
update public.works set access_level = 'protected' where id = pg_temp.id('b5');
select pg_temp.as_backup();
select private.recovery_close();
select private.recovery_reapply(l) from list;
select results_eq($$ select status::text, access_level::text from public.works where id in (pg_temp.id('b5'), pg_temp.id('b7')) order by id $$, $$ values ('published', 'protected'), ('draft', 'public') $$,
  'closed in the backup, public on the list: stays closed until the author looks');
select private.recovery_open();

-- ── Finding 5: the Terms that were shown ──────────────────────────────────────────────────
delete from public.terms_acceptances;
insert into public.policy_versions (policy, version, change, summary_en, summary_ne, text_en, text_ne, published_at, effective_at)
select 'terms', v, c, 'Placeholder', 'Placeholder', repeat('Placeholder. ', 20), repeat('Placeholder. ', 20), now() - interval '40 days', now() - d
from (values ('1.0', 'first', interval '20 days'), ('2.0', 'significant', interval '1 minute')) x(v, c, d);
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at, email_confirmed_at)
select pg_temp.id('200' || n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'terms-320-' || n || '@example.test',
  '{"display_name":"Placeholder","age_declared":13}'::jsonb || m, now(), now(), now()
from (values (1, '{"terms_version":"2.0"}'::jsonb), (2, '{"terms_version":"1.0"}'), (3, '{}'), (4, '{"terms_version":"9.0"}'), (5, '{"terms_version":2.0}'), (6, '{"terms_version":"2.0","age_declared":null}')) x(n, m);
select results_eq($$ select right(s.user_id::text, 1), s.age_declared::integer, (select string_agg(a.version, ',') from public.terms_acceptances a where a.user_id = s.user_id), private.terms_due(s.user_id)
  from public.profile_settings s where s.user_id::text like '%3200000020%' order by 1 $$,
  $$ values ('1', 13, '2.0', null), ('2', 13, null, '2.0'), ('3', 13, null, '2.0'), ('4', 13, null, '2.0'), ('5', 13, '2.0', null), ('6', null, null, '2.0') $$,
  'only the version that was shown and is in force; an older, a missing or an invented one is asked for, and the age is a matter of its own');
select tests.authenticate_as(pg_temp.id('2002'));
select throws_ok($$ insert into public.comments (work_id, body) values (pg_temp.id('b6'), 'Placeholder') $$, 'PT428', null, 'whoever saw 1.0 is asked about 2.0 first');
select is((select count(*)::integer from public.terms_acceptances), 0, 'and nothing was written down for them');
select tests.as_owner();
delete from auth.users where email like 'terms-320-%';

-- ── Finding 6: the old database is lost ───────────────────────────────────────────────────
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
create function pg_temp.mail(p_final boolean, p_lost boolean) returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.as_backup();
  update public.profile_settings set reply_emails = true;
  delete from public.notifications; delete from private.outbox;
  insert into private.outbox (kind, user_id) values ('support_reply', pg_temp.id('1001'));
  perform private.recovery_close();
  v := pg_temp.code(format('select private.recovery_reapply(%L::jsonb, %L)', (select pg_temp.whole(l || jsonb_build_object('final', p_final)) from list), p_lost));
  if v = 'done' then
    -- The same once more, as somebody would after a doubt; and another email from the time before.
    insert into private.outbox (kind, user_id) values ('support_reply', pg_temp.id('1001'));
    perform private.recovery_reapply((select pg_temp.whole(l || jsonb_build_object('final', p_final)) from list), p_lost);
    v := (select count(*) from public.profile_settings where reply_emails) || ' on, ' || (select count(*) from private.outbox where done_at is null) || ' waiting, '
      || (select count(*) from public.notifications where kind = 'emails_off') || ' told, the other way round: ' || left(pg_temp.code(format('select private.recovery_open(%L)', not p_lost)), 5);
    perform private.recovery_open(p_lost);
  end if;
  perform private.recovery_close(); update private.site_settings set closed_at = null, closed_as = null; grant usage on schema public to public, anon, authenticated;
  return v;
end; $$;
select is(pg_temp.mail(true, false), '5 on, 0 waiting, 0 told, the other way round: 55000', 'last list, old database there: as each reader had it');
select is(pg_temp.mail(true, true), '0 on, 0 waiting, 4 told, the other way round: 55000', 'last list, but lost: off for everybody, whatever the list says about itself');
select is(pg_temp.mail(false, true), '0 on, 0 waiting, 4 told, the other way round: 55000', 'a copy, lost: off for everybody');
select matches(pg_temp.mail(false, false), '^55000 This is not the last list', 'a copy, nothing said: refused before anything changes');

-- ── Finding 7: a reaction from before names were shown ────────────────────────────────────
delete from public.reactions; delete from private.deletion_records;
insert into public.reactions (work_id, user_id, kind, shown_as, recovery_id) values (pg_temp.id('b6'), pg_temp.id('1002'), 'loved', null, pg_temp.id('71'));
delete from public.reactions;
select results_eq($$ select kind, id from private.deletion_records $$, $$ values ('reaction', pg_temp.id('71')) $$, 'taken back: on the list');
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
delete from private.deletion_records;
insert into public.reactions (work_id, user_id, kind, shown_as, recovery_id) values (pg_temp.id('b6'), pg_temp.id('1002'), 'loved', null, pg_temp.id('71')), (pg_temp.id('b6'), pg_temp.id('1003'), 'loved', null, pg_temp.id('72'));
select is((select shown_as from public.reactions where recovery_id = pg_temp.id('71')), null, 'its public number stays empty');
select is((select loved from public.work_engagement where work_id = pg_temp.id('b6')), 2, 'the backup counts it again');
select pg_temp.as_backup();
select private.recovery_close();
select is((select (private.recovery_reapply(l) ->> 'reaction')::integer from list), 1, 'found by its number');
select private.recovery_reapply(l) from list;
select is((select loved from public.work_engagement where work_id = pg_temp.id('b6')), 1, 'after two times the total is right, and the other one is still counted');
select private.recovery_open();
select is((select count(*)::integer from public.reactions where recovery_id is null), 0, 'every reaction has a number');
-- Two at once, or one after the other: one reader, one reaction.
select tests.authenticate_as(pg_temp.id('1003'));
select public.accept_terms('2.0');
insert into public.reactions (work_id, kind) values (pg_temp.id('b6'), 'emotional');
select is((select string_agg(kind::text, ',') from public.reactions), 'emotional', 'the new one takes the place of the old one');
select throws_ok($$ insert into public.reactions (work_id, kind, recovery_id) values (pg_temp.id('b7'), 'loved', gen_random_uuid()) $$, '42501', null, 'nobody chooses the number');
select tests.as_owner();

-- ── Finding 8: a request that a period has ended ──────────────────────────────────────────
delete from private.deletion_records; delete from private.support_requests; delete from private.file_removals;
create function pg_temp.requests() returns void language sql as $$
  insert into private.support_requests (id, ref, user_id, guest_email, locale, category, priority, status, words, created_at, confirmed_at, closed_at, resolved_at) values
    (pg_temp.id('91'), 'GAU-2020-32001', pg_temp.id('1002'), null, 'en', 'other', 'normal', 'closed', '\x00', now() - interval '14 months', now() - interval '14 months', now() - interval '13 months', now() - interval '13 months'),
    (pg_temp.id('92'), 'GAU-2020-32002', null, 'guest@example.test', 'en', 'other', 'normal', 'submitted', '\x00', now() - interval '3 days', null, null, null),
    (pg_temp.id('93'), 'GAU-2020-32003', pg_temp.id('1002'), null, 'en', 'other', 'normal', 'review', '\x00', now(), now(), null, null),
    (pg_temp.id('94'), 'GAU-2020-32004', pg_temp.id('1002'), null, 'en', 'other', 'normal', 'review', '\x00', now(), now(), null, null);
  insert into private.support_messages (id, request_id, from_author, body) values (pg_temp.id('e1'), pg_temp.id('91'), false, 'Placeholder message');
  insert into private.support_files (request_id, message_id, path, bytes, width, height, stored_at) values (pg_temp.id('91'), pg_temp.id('e1'), 'requests/placeholder.webp', 1, 1, 1, now()); $$;
select pg_temp.requests();
select is(private.retention_step('support', true) + private.retention_step('support_unconfirmed', true), 2, 'one was over, one never confirmed');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select public.support_delete(pg_temp.id('93'));
select tests.as_owner();
select results_eq($$ select kind, right(id::text, 2) from private.deletion_records order by 2 $$, $$ values ('request', '91'), ('request', '92'), ('request', '93') $$, 'each one is on the list, however it went');
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
delete from private.support_requests; delete from private.deletion_records; delete from private.file_removals;
select pg_temp.requests();
select pg_temp.as_backup();
select private.recovery_close();
select is((select (private.recovery_reapply(l) ->> 'request')::integer from list), 3, 'the backup had brought them back');
select is((select string_agg(ref, ',') from private.support_requests), 'GAU-2020-32004', 'only the open one stays');
select is((select count(*)::integer from private.support_messages) + (select count(*)::integer from private.support_files), 0, 'no message and no picture of the others');
select results_eq($$ select path from private.file_removals $$, $$ values ('requests/placeholder.webp') $$, 'and the stored picture is to be deleted');
select private.recovery_open();
-- Other periods: what had ended goes before the copy opens, if deletion was switched on; otherwise not.
insert into public.notifications (user_id, kind, created_at) values (pg_temp.id('1002'), 'emails_off', now() - interval '91 days');
select pg_temp.as_backup();
select private.recovery_close();
select private.recovery_reapply(l) from list;
select is((select count(*)::integer from public.notifications where created_at < now() - interval '90 days'), 1, 'the switch is off: it is left alone');
update private.site_settings set retention_enabled = true;
select private.recovery_reapply(l) from list;
select is((select count(*)::integer from public.notifications where created_at < now() - interval '90 days'), 0, 'the switch is on: gone before anybody comes in');
update private.site_settings set retention_enabled = false;
select private.recovery_open();

-- ── Finding 9: the switch covers the statistics ───────────────────────────────────────────
delete from private.analytics_site_daily; delete from private.analytics_salts;
insert into private.analytics_site_daily (day, events) values ((private.analytics_today() - interval '26 months')::date, 1), (private.analytics_today(), 1);
insert into private.analytics_salts (day, salt) values (private.analytics_today() - 2, decode(repeat('ab', 32), 'hex'));
create temp table run as select private.run_jobs() as j;
select is((select j #>> '{retention,analytics}' from run), '1', 'the regular job counts the old total');
select is((select count(*)::integer from private.analytics_site_daily), 2, 'and leaves it: the switch is off');
select is((select count(*)::integer from private.analytics_salts), 0, 'the codes of the day before yesterday go in any case');
select private.record_visit(repeat('c', 64), 'view', 'home', 'en', null, null, null, null, null);
select is((select count(*)::integer from private.analytics_site_daily), 2, 'a visit, which begins a new day, deletes no total either');
update private.site_settings set retention_enabled = true;
select is(private.run_jobs() #>> '{retention,analytics}', '1', 'switched on');
select is((select count(*)::integer from private.analytics_site_daily), 1, 'it goes');
update private.site_settings set retention_enabled = false;

-- ── Finding 10: closed by an earlier version ──────────────────────────────────────────────
-- As migrations 29 and 30 leave it: closed, but not as what.
update private.site_settings set closed_at = now() - interval '1 hour', closed_as = null, reconciled_at = now(), closed_usage = null;
revoke usage on schema public from public, anon, authenticated;
select matches(pg_temp.code('select private.recovery_open(true)'), '^55000', 'it does not open');
select private.recovery_close();
select results_eq($$ select closed_as, reconciled_at from private.site_settings $$, $$ values ('restored', null::timestamptz) $$, 'closing it again says as what, and asks for a list');
select pg_temp.as_backup();
select is((select left(pg_temp.code(format('select private.recovery_reapply(%L::jsonb)', l)), 4) from list), 'done', 'then the list is applied');
select private.recovery_open();
-- A backup that was made while the old database was closed, or after a list had been applied.
select private.recovery_close('source');
select private.recovery_close();
select results_eq($$ select closed_as, reconciled_at from private.site_settings $$, $$ values ('restored', null::timestamptz) $$, 'a copy of a closed database does not open without a list');
select matches(pg_temp.code('select private.recovery_open()'), '^55000', 'indeed not');
select matches(pg_temp.code($$select private.recovery_close('source')$$), '^55000 This is a restored copy', 'nor does it pass for the old database');
update private.site_settings set closed_at = null, closed_as = null, closed_usage = null; grant usage on schema public to public, anon, authenticated;

-- ── Remark: exactly the rights of before ──────────────────────────────────────────────────
revoke usage on schema public from public;
select private.recovery_close('source');
select ok(not has_schema_privilege('anon', 'public', 'usage') and not has_schema_privilege('authenticated', 'public', 'usage'), 'closed');
select private.recovery_open();
select results_eq($$ select has_schema_privilege('anon', 'public', 'usage'), has_schema_privilege('authenticated', 'public', 'usage'),
  exists (select 1 from pg_namespace n, aclexplode(n.nspacl) a where n.nspname = 'public' and a.grantee = 0 and a.privilege_type = 'USAGE') $$, $$ values (true, true, false) $$, 'who did not have it before does not get it');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select throws_ok($$ select private.next_list(false) $$, '42501', null, 'none of it through the API');
select throws_ok($$ select private.recovery_reapply('{}', true) $$, '42501', null, 'nor this');
select tests.as_owner();
select * from finish();
rollback;
