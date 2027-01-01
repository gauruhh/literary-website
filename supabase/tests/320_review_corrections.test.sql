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
  update private.site_settings set list_seq = 0, applied_seq = null, histories = histories[1:1], began = began[1:1]; $$;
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
select private.recovery_copied((c #>> '{list,histories,-1}')::uuid, (c ->> 'seq')::bigint, c ->> 'sha256') from b;
select private.recovery_copied((c #>> '{list,histories,-1}')::uuid, (c ->> 'seq')::bigint, c ->> 'sha256') from a;
select is((select encode(copy_sha256, 'hex') from private.site_settings), (select c ->> 'sha256' from b), 'the older one arrives last: the note stays with the newer');
select is(private.recovery_copied((select histories[cardinality(histories)] from private.site_settings), 99999, repeat('a', 64)), false, 'refused');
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
-- Sixth review, R5: the website takes the number only.
select matches(pg_temp.with_list(jsonb_build_object('version', v)), '^22023 This list has a version', 'nor one that is no number: ' || v::text) from unnest(array['"3"', 'true', '[3]', 'null']::jsonb[]) v;
select is(pg_temp.with_list(p), '22023 ' || m, 'damaged: ' || left(p::text, 60)) from (values
  ('{"format": "other"}'::jsonb, 'This is not a list of deletions.'), ('{"seq": "7"}', 'This list is not complete.'), ('{"final": "true"}', 'This list is not complete.'),
  ('{"works": null}', 'This list is not complete.'), ('{"records": [["comment"]]}', 'This list is damaged.'), ('{"silent": [7]}', 'This list is damaged.'),
  ('{"grants": [["00000000-0000-4000-8000-320000001001", null, 1]]}', 'This list is damaged.'),
  ('{"works": [["00000000-0000-4000-8000-3200000000b1", "secret", false, "public", 1]]}', 'This list is damaged.'),
  ('{"works": [["00000000-0000-4000-8000-3200000000b1", "published", false, "open", 1]]}', 'This list is damaged.'),
  ('{"chapters": [["00000000-0000-4000-8000-3200000000b1", "published", "no"]]}', 'This list is damaged.')) v(p, m);
select is(pg_temp.with_list('{"works": [["not a number", "published", false, "public", 1]]}'), '22023 This list is damaged.', 'nor something that is no number');
-- Fourth review (1 January 2027), finding 2: every field has a rule, and everything is there once. The same
-- entries as in src/lib/recovery/copy.test.ts.
create function pg_temp.entries() returns table (part text, entry jsonb) language sql as $$
  select p, x from (values ('records', '["request", "ID", "AT"]'), ('barred', '["SUM", "AT"]'), ('silent', '"ID"'), ('terms', '["ID", "2.0", "AT"]'),
    ('policies', '["privacy", "2.0", "AT", "AT", "minor", "SUM"]'), ('waiting', '["request", "ID"]'), ('held', '["case", "ID", null]'),
    ('requests', '["ID", "closed", "AT", "AT", false]'), ('cases', '"ID"'), ('decisions', '["ID", "ID", 3, "spam", "AT", "AT", null, null, null]'),
    ('hidden', '["ID", "hidden"]'), ('keys', '["ID", 2, false]'), ('grants', '["ID", "ID", 1]'), ('works', '["ID", "draft", true, "protected", 0]'),
    ('chapters', '["ID", "published", false]'), ('collections', '["ID", "draft"]')) v(p, e),
    lateral (select replace(replace(replace(e, 'ID', '88888888-8888-4888-8888-888888888888'), 'AT', '2027-01-05T10:20:30.5+00:00'), 'SUM', repeat('a', 64))::jsonb x) y; $$;
-- What is said about the list with these entries added to one of its parts.
create function pg_temp.fault(p_part text, variadic p_entries jsonb[]) returns text language sql as $$
  select coalesce(private.list_fault(pg_temp.whole(l || jsonb_build_object(p_part, (l -> p_part) || to_jsonb(p_entries)))), 'whole') from list; $$;
select is((select count(*)::integer from pg_temp.entries()), 16, 'every part of a list');
select is(pg_temp.fault(part, entry), 'whole', part || ': everything it can say') from pg_temp.entries();
select is(pg_temp.fault(part, entry, entry), 'This list is damaged.', part || ': twice') from pg_temp.entries();
select is(array(select n from generate_series(0, jsonb_array_length(entry) - 1) n where pg_temp.fault(part, jsonb_set(entry, array[n::text], '["?"]')) = 'whole'), '{}', part || ': no field may be something else')
  from pg_temp.entries() where jsonb_typeof(entry) = 'array';
select is(pg_temp.fault(part, entry || '1'), 'This list is damaged.', part || ': a field too many') from pg_temp.entries() where jsonb_typeof(entry) = 'array';
select is(pg_temp.fault('requests', entry), 'This list is damaged.', 'a request like this: ' || (entry - 0)::text) from (values
  (jsonb_build_array(pg_temp.id('99'), 'resolved', 'invalid', null, false)), (jsonb_build_array(pg_temp.id('99'), 'resolved', 'now', null, false)), (jsonb_build_array(pg_temp.id('99'), 'resolved', 'infinity', null, false)),
  (jsonb_build_array(pg_temp.id('99'), 'resolved', '2026-02-30T10:00:00+00:00', null, false)), (jsonb_build_array(pg_temp.id('99'), 'resolved', '2026-12-30', null, false)),
  (jsonb_build_array(pg_temp.id('99'), 'resolved', null, null, false)), (jsonb_build_array(pg_temp.id('99'), 'review', '2026-12-30T10:00:00+00:00', null, false)),
  (jsonb_build_array(pg_temp.id('99'), 'closed', '2026-12-30T10:00:00+00:00', null, false)), (jsonb_build_array(pg_temp.id('99'), 'lost', null, null, false))) v(entry);
select is(private.list_fault(pg_temp.whole(l || p)), 'This list is not complete.', 'the head: ' || p::text) from list, (values ('{"made_at": "now"}'::jsonb), ('{"made_at": "2026-02-30T10:00:00+00:00"}'),
  ('{"seq": 1.5}'), ('{"seq": -1}'), ('{"seq": 0}'), ('{"confirmed": 900000}'), ('{"confirmed": "1"}'), ('{"began": ["0"]}'), ('{"began": []}'), ('{"histories": [], "began": []}'), ('{"histories": ["other"]}'), ('{"numbered": -1}'), ('{"numbered": null}')) v(p);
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
-- Other periods: no restore ends one (second review, finding D; until then it did, if the switch was on in the backup).
insert into public.notifications (user_id, kind, created_at) values (pg_temp.id('1002'), 'emails_off', now() - interval '91 days');
select pg_temp.as_backup();
update private.site_settings set retention_enabled = true;
select private.recovery_close();
select is((select retention_enabled from private.site_settings), false, 'a restored copy has the switch off, whatever the backup says');
update private.site_settings set retention_enabled = true;
select private.recovery_reapply(l) from list;
select is((select count(*)::integer from public.notifications where created_at < now() - interval '90 days'), 1, 'and even if somebody turns it on now, applying the list ends no period');
update private.site_settings set retention_enabled = false;
select private.recovery_open();
select is(private.run_jobs() -> 'deleting', 'false', 'nor does the regular job, before the author switches it on');
select is((select count(*)::integer from public.notifications where created_at < now() - interval '90 days'), 1, 'it is still there');
delete from public.notifications;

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
-- Third review, R2. Nobody wrote down who could use the schema: said, not guessed.
select matches(pg_temp.code('select private.recovery_open()'), '^55000 It is not known who could use', 'who may come in is not guessed');
select ok(not has_schema_privilege('anon', 'public', 'usage') and (select closed_at is not null from private.site_settings), 'it stays closed');
select matches(pg_temp.code($$select private.recovery_usage(array['service_role'])$$), '^22023', 'only the three it is about');
select private.recovery_usage(array['public', 'anon', 'authenticated']);
select matches(pg_temp.code($$select private.recovery_usage('{}')$$), '^55000', 'said once');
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
-- ── Second review (30 December 2026) ─────────────────────────────────────────────────────
-- Question 3: nobody had access before, and asking twice.
update private.site_settings set closed_at = null, closed_as = null, closed_usage = null;
revoke usage on schema public from public, anon, authenticated;
select private.recovery_close('source');
select private.recovery_open();
select ok(not has_schema_privilege('anon', 'public', 'usage') and not has_schema_privilege('authenticated', 'public', 'usage'), 'nobody had it before: nobody gets it');
select private.recovery_open();
select ok(not has_schema_privilege('anon', 'public', 'usage') and not has_schema_privilege('authenticated', 'public', 'usage'), 'also not by opening twice');
-- Third review, R2: the same in a restored copy, closed twice.
select private.recovery_close();
select private.recovery_close();
select is((select closed_usage from private.site_settings), '{}', 'nobody, and that was looked up');
select pg_temp.as_backup();
select lives_ok($$ select private.recovery_reapply(l), private.recovery_open() from list $$, 'it opens');
select ok(not has_schema_privilege('anon', 'public', 'usage') and not has_schema_privilege('authenticated', 'public', 'usage'), 'nobody had it before: nobody gets it in the copy');
-- A backup from before migration 32 whose rights were gone when that migration came: not known is not nobody.
update private.site_settings set usage_unknown = true;
select private.recovery_close();
select is((select closed_usage from private.site_settings), null, 'who had it is not known');
update private.site_settings set usage_unknown = false;
update private.site_settings set closed_at = null, closed_as = null, closed_usage = null;
grant usage on schema public to public, anon, authenticated;

-- B. One number, two lists; and a backup from after the two had parted.
delete from private.deletion_records; delete from public.notifications; delete from private.recovery_doubts;
update private.site_settings set list_seq = 0, applied_seq = null, histories = histories[1:1], began = began[1:1];
select private.recovery_copied((c #>> '{list,histories,-1}')::uuid, (c ->> 'seq')::bigint, c ->> 'sha256') from (select private.recovery_copy() c) x;
select is((select private.deletion_list() -> 'confirmed'), '1', 'the list says which copy is known to have arrived');
update private.site_settings set copy_seq = null, list_seq = 4;
update list set l = private.deletion_list();
select is((select l -> 'began' from list), '[0]', 'where the database began');
select pg_temp.as_backup();
select private.recovery_close();
select private.recovery_reapply(l, true) from list;
select is(pg_temp.with_list(jsonb_build_object('silent', jsonb_build_array(gen_random_uuid())), true), '22023 Another list with the same number was applied before. Restore the backup again and find out which one is right.', 'the same number with another content is refused');
select is(pg_temp.with_list('{}', true), 'done', 'the same list again is not');
select private.recovery_open(true);
update list set l = private.deletion_list();
select results_eq($$ select l -> 'began', l -> 'seq' from list $$, $$ values ('[0, 5]'::jsonb, '6'::jsonb) $$, 'the restored one began after the fifth list of the old one');
create function pg_temp.parent(p_seq bigint) returns text language plpgsql as $$
begin
  update private.site_settings set closed_at = null, closed_as = null, histories = (select array[(l #>> '{histories,0}')::uuid] from list), began = '{0}', list_seq = p_seq, applied_seq = null;
  perform private.recovery_close();
  return pg_temp.with_list('{}', true);
end; $$;
select is(pg_temp.parent(4), 'done', 'a backup of the old one from before: its list fits');
select matches(pg_temp.parent(5), '^22023 This backup was made after the database that wrote the list had gone its own way', 'one from after: this list knows nothing of what was deleted there since');
select matches(pg_temp.with_list(jsonb_build_object('histories', (select jsonb_build_array(gen_random_uuid()) || (l -> 'histories') from list), 'began', '[0, 1, 2]'::jsonb), true),
  '^22023 This list belongs to another database', 'every database the backup goes back to has to be the same, not only the last');
select matches(pg_temp.with_list('{"began": [0]}', true), '^22023 This list is not complete', 'a beginning for each database');

-- C. Policies, both ways. In the backup: 1.0 applies, 2.0 is announced for next month, 3.0 was to begin in a week.
update private.site_settings set closed_at = null, closed_as = null; grant usage on schema public to public, anon, authenticated;
create function pg_temp.words(p text) returns text language sql immutable as $$ select repeat('Placeholder ' || p || '. ', 20); $$;
create function pg_temp.policy(v text, c text, from_day interval, p_text text default null) returns void language sql as $$
  insert into public.policy_versions (policy, version, change, summary_en, summary_ne, text_en, text_ne, published_at, effective_at)
  values ('terms', v, c, 'Placeholder', 'Placeholder', pg_temp.words(coalesce(p_text, v)), pg_temp.words(coalesce(p_text, v) || ' ne'), date_trunc('day', now()) - interval '40 days', now() + from_day); $$;
create function pg_temp.only(variadic v text[]) returns void language plpgsql as $$
begin
  alter table public.policy_versions disable trigger policy_versions_keep;
  delete from public.policy_versions where version <> all (v);
  alter table public.policy_versions enable trigger policy_versions_keep;
end; $$;
create function pg_temp.notice(v text) returns void language sql as $$
  insert into public.notifications (user_id, kind, detail) values (pg_temp.id('1001'), 'policy', jsonb_build_object('policy', 'terms', 'version', v)); $$;
select pg_temp.only('none');
delete from public.terms_acceptances;
select pg_temp.policy('1.0', 'first', interval '-20 days');
insert into public.terms_acceptances (user_id, version) values (pg_temp.id('1001'), '1.0');
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
select is((select jsonb_array_length(l #> '{policies,0}') from list), 6, 'version, both times, kind of change and the sum of the texts');
select ok((select l::text !~ 'Placeholder' from list), 'never the text');
select pg_temp.policy('2.0', 'significant', interval '30 days'), pg_temp.policy('3.0', 'significant', interval '-1 second');
select pg_temp.notice('1.0'), pg_temp.notice('2.0'), pg_temp.notice('3.0');
select pg_temp.as_backup();
-- The backup is an hour old (here everything happens at one moment).
delete from public.audit_log;
update auth.users set created_at = now() - interval '1 hour';
select private.recovery_close();
create temp table told as select private.recovery_reapply(l) as r from list;
select is((select r ->> 'policies_withdrawn' from told), '2', 'withdrawn since the backup: one that would come, and one whose day has come meanwhile');
select is((select string_agg(version, ',') from public.policy_versions), '1.0', 'neither is there any more');
select is((select string_agg(detail ->> 'version', ',') from public.notifications where kind = 'policy'), '1.0', 'nor what told readers about them');
select lives_ok($$ select private.recovery_open() $$, 'nothing is missing: it opens');
select results_eq($$ select private.current_terms(), private.terms_due(pg_temp.id('1001')), private.terms_due(pg_temp.id('1002')) $$, $$ values ('1.0', null, '1.0') $$, 'the text in force, and who still has to accept it');
select throws_ok($$ delete from public.policy_versions where version = '1.0' $$, '42501', null, 'in an open database nobody takes back a version that applies');
-- Published again under the same number, with another text or for another day; and one the backup does not know.
select pg_temp.policy('2.0', 'significant', interval '10 days', 'second text'), pg_temp.policy('2.1', 'minor', interval '20 days');
insert into public.terms_acceptances (user_id, version) values (pg_temp.id('1002'), '1.0');
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
select pg_temp.only('1.0');
select pg_temp.policy('2.0', 'significant', interval '10 days');
select pg_temp.notice('2.0');
delete from public.terms_acceptances where user_id = pg_temp.id('1002');
select pg_temp.as_backup();
select private.recovery_close();
update told set r = (select private.recovery_reapply(l) from list);
select results_eq($$ select r ->> 'policies_withdrawn', r ->> 'policies_missing', r ->> 'terms_added' from told $$, $$ values ('1', '2', '1') $$, 'the old text goes, two are missing, and an acceptance comes only from the list');
select is(pg_temp.code('select private.recovery_open()'), '55000 The policies are not as on the list. Put back first (private.policies_put_back): terms 2.0, terms 2.1.', 'it stays closed and says which');
create function pg_temp.put(v text, p_text text, p_summary text default 'Placeholder') returns text language sql as $$
  select pg_temp.code(format('select 1 / private.policies_put_back(%L::jsonb)', jsonb_build_array(jsonb_build_object('policy', 'terms', 'version', v,
    'summary_en', p_summary, 'summary_ne', 'Placeholder', 'text_en', pg_temp.words(p_text), 'text_ne', pg_temp.words(p_text || ' ne'), 'urgent_reason', null)))); $$;
select matches(pg_temp.put('2.0', '2.0'), '^22012', 'the older text is not taken for it');
select matches(pg_temp.put('2.5', '2.5'), '^22012', 'nor an invented version');
select matches(pg_temp.put('2.0', 'second text', 'Placeholder other'), '^22012', 'nor the right text with another summary');
select matches(pg_temp.code('select private.policies_put_back(null)'), '^22023', 'nor nothing at all');
select is(pg_temp.put('2.0', 'second text'), 'done', 'the right one is');
select matches(pg_temp.put('2.0', 'second text'), '^22012', 'once');
select matches(pg_temp.code('select private.recovery_open()'), '^55000 .* terms 2.1\.$', 'one is still missing');
select is(pg_temp.put('2.1', '2.1'), 'done', 'the last one');
-- One that somebody has added while the copy was being repaired.
select pg_temp.policy('3.0', 'significant', interval '40 days');
select is(pg_temp.code('select private.recovery_open()'), '55000 The policies are not as on the list. Not on the list: terms 3.0. Apply the list once more.', 'one too many is noticed as well');
select is((select private.recovery_reapply(l) ->> 'policies_missing' from list), '0', 'the list again: nothing is missing');
select lives_ok($$ select private.recovery_open() $$, 'now it opens');
select is((select jsonb_agg(private.policy_line(v) order by v.effective_at) from public.policy_versions v), (select l -> 'policies' from list), 'exactly as in the old database, with its times');
select is((select count(*)::integer from public.notifications where detail ->> 'version' in ('2.0', '2.1')) + (select count(*)::integer from private.outbox where kind = 'policy'), 0, 'nobody is told twice');
select matches(pg_temp.put('2.1', '2.1'), '^55000', 'never in an open database');
-- The same moment in another time zone is the same.
set local timezone = 'Asia/Kathmandu';
select pg_temp.as_backup();
select private.recovery_close();
select is((select private.recovery_reapply(l) ->> 'policies_withdrawn' from list), '0', 'the times are compared, not how they are written');
set local timezone = 'UTC';
-- A version that applied in the backup cannot be missing on a later list.
select is(pg_temp.with_list(jsonb_build_object('policies', (select (l -> 'policies') - 0 from list), 'seq', 900)), '22023 A version of the policies that already applied in the backup is not the same on the list. Stop and look.', 'then something is wrong: nothing is changed');
select is((select count(*)::integer from public.policy_versions), 3, 'indeed nothing');
select private.recovery_open();

-- D. What the backup knows may be out of date. Accounts 3001 and 3002 and two guests' requests are not
-- confirmed in the backup and their time is over; 3001 and the first request are confirmed afterwards. The
-- third request is closed in the backup and opened again afterwards; reader 1001 has made an appeal since.
delete from private.support_requests; delete from private.deletion_records; delete from private.recovery_doubts;
create function pg_temp.doubtful() returns void language sql as $$
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  select pg_temp.id('300' || n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'late-320-' || n || '@example.test', '{"display_name":"Placeholder","age_declared":13}', now() - interval '32 days', now()
  from generate_series(1, 2) n on conflict (id) do update set email_confirmed_at = null;
  delete from private.support_requests; delete from private.deletion_records;
  insert into private.support_requests (id, ref, user_id, guest_email, locale, category, priority, status, words, created_at, confirmed_at, closed_at, resolved_at) values
    (pg_temp.id('94'), 'GAU-2020-32011', null, 'guest@example.test', 'en', 'other', 'normal', 'submitted', '\x00', now() - interval '3 days', null, null, null),
    (pg_temp.id('95'), 'GAU-2020-32012', null, 'guest@example.test', 'en', 'other', 'normal', 'submitted', '\x01', now() - interval '3 days', null, null, null),
    (pg_temp.id('96'), 'GAU-2020-32013', pg_temp.id('1002'), null, 'en', 'other', 'normal', 'closed', '\x00', now() - interval '14 months', now() - interval '14 months', now() - interval '13 months', now() - interval '13 months');
  delete from private.moderation_flags;
  insert into private.moderation_flags (user_id, kind, times, last_at) select pg_temp.id('100' || n), 'many_reports', 1, now() - interval '100 days' from generate_series(1, 2) n; $$;
select pg_temp.doubtful();
update auth.users set email_confirmed_at = now() where id = pg_temp.id('3001');
update private.support_requests set confirmed_at = now() where id = pg_temp.id('94');
update private.support_requests set status = 'review', closed_at = null, resolved_at = null where id = pg_temp.id('96');
insert into private.support_requests (id, ref, user_id, locale, category, priority, status, words, confirmed_at)
values (pg_temp.id('97'), 'GAU-2020-32014', pg_temp.id('1001'), 'en', 'appeal', 'normal', 'review', '\x02', now());
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
select ok((select l::text !~ 'example|GAU|Placeholder' from list), 'numbers only');
-- Everything a period would end now, with the switch on.
create function pg_temp.ended() returns text language sql as $$
  select concat_ws(' ', 'accounts', private.retention_step('unconfirmed', false), 'guests', private.retention_step('support_unconfirmed', false), 'requests', private.retention_step('support', false), 'flags', private.retention_step('flags', false)); $$;
create function pg_temp.after_restore(p_lost boolean) returns text language plpgsql as $$
declare r jsonb;
begin
  perform pg_temp.as_backup(); perform pg_temp.doubtful(); delete from private.recovery_doubts;
  perform private.recovery_close();
  r := (select private.recovery_reapply(l, p_lost) from list);
  perform private.recovery_open(p_lost);
  return concat_ws(' ', pg_temp.ended(), 'held', r ->> 'held', 'reopened', r ->> 'requests_reopened');
end; $$;
select pg_temp.doubtful(); delete from private.recovery_doubts;
select is(pg_temp.ended(), 'accounts 2 guests 2 requests 1 flags 2', 'on what the backup says, all of it would go');
select is(pg_temp.after_restore(false), 'accounts 1 guests 1 requests 0 flags 1 held 3 reopened 1', 'with the last list only what was really unconfirmed, closed or finished');
select ok((select email_confirmed_at is null from auth.users where id = pg_temp.id('3001')), 'nobody is confirmed by a list');
select is((select private.retention_step('unconfirmed', true) + private.retention_step('support_unconfirmed', true)), 2, 'switched on');
select ok(exists (select 1 from auth.users where id = pg_temp.id('3001')) and not exists (select 1 from auth.users where id = pg_temp.id('3002')), 'whoever had confirmed is still there');
select is((select status from private.support_requests where id = pg_temp.id('96')), 'review', 'a request that was opened again is open again');
select is(pg_temp.after_restore(true), 'accounts 0 guests 0 requests 0 flags 1 held 5 reopened 1', 'a lost database: who confirmed after the list is unknown, so nobody goes yet');
select is((select count(*)::integer from private.recovery_doubts where until = now() + private.kept_for('unconfirmed') and kind = 'account'), 1, 'but the same period runs once more from now');
update private.recovery_doubts set until = now() - interval '1 minute' where until is not null;
select is(pg_temp.ended(), 'accounts 1 guests 1 requests 0 flags 1', 'after it they go; what the list has proven stays');
delete from auth.users where id = pg_temp.id('3001');
select is((select count(*)::integer from private.recovery_doubts where id = pg_temp.id('3001')), 0, 'no line is left of an account that is gone');
-- The other way round: off in the backup, on in the old database.
select is((select private.list_fault(l) from list), null, 'the list is whole');
update private.site_settings set retention_enabled = true;
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
select pg_temp.as_backup();
update private.site_settings set retention_enabled = false;
select private.recovery_close();
select is((select private.recovery_reapply(l) ->> 'deleting_was_on' from list), 'true', 'it says that deletion was on in the old database');
select is((select retention_enabled from private.site_settings), false, 'and leaves it off for the author to decide');
select private.recovery_open();

-- ── Third review (30 December 2026) ──────────────────────────────────────────────────────
-- R1. A second restore, of a backup without and with what the first one had kept back.
select pg_temp.doubtful();
delete from private.recovery_doubts;
update auth.users set email_confirmed_at = now() where id = pg_temp.id('3001');
update private.support_requests set confirmed_at = now() where id = pg_temp.id('94');
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
select is(pg_temp.after_restore(false), 'accounts 1 guests 1 requests 1 flags 2 held 2 reopened 0', 'kept back after the first restore: 3001 and one request');
create temp table first_holds as select * from private.recovery_doubts;
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
select is((select jsonb_array_length(l -> 'held') from list), 2, 'the next list takes them along');
create function pg_temp.second(p_with_hold boolean, p_lost boolean) returns text language plpgsql as $$
begin
  perform pg_temp.as_backup(); perform pg_temp.doubtful(); delete from private.recovery_doubts;
  if p_with_hold then insert into private.recovery_doubts select * from first_holds; end if;
  perform private.recovery_close(); perform private.recovery_reapply(l, p_lost) from list; perform private.recovery_open(p_lost);
  update private.recovery_doubts set until = now() - interval '1 minute' where until is not null;
  return concat_ws(' ', pg_temp.ended(), (select count(*) from private.recovery_doubts d where d.until is null));
end; $$;
select is(pg_temp.second(false, false), 'accounts 1 guests 1 requests 1 flags 2 2', 'the last list, a backup from before the first restore');
select is(pg_temp.second(true, false), 'accounts 1 guests 1 requests 1 flags 2 2', 'the last list, a backup from after it');
select is(pg_temp.second(false, true), 'accounts 1 guests 1 requests 1 flags 2 2', 'a lost database: also after 30 days');
select is(pg_temp.second(true, true), 'accounts 1 guests 1 requests 1 flags 2 2', 'and with the later backup');
-- A period that has begun again goes on in the next copy; it does not end earlier.
update private.recovery_doubts set until = now() + interval '20 days' where kind = 'account';
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
select pg_temp.as_backup();
delete from private.recovery_doubts;
select private.recovery_close();
select private.recovery_reapply(l) from list;
select is((select until from private.recovery_doubts where id = pg_temp.id('3001')), now() + interval '20 days', 'the rest of the period, not none');
select private.recovery_reapply(l, true) from list;
select is((select until from private.recovery_doubts where id = pg_temp.id('3001')), now() + private.kept_for('unconfirmed'), 'a lost database: the longer of the two');
select private.recovery_open(true);
-- Settled: gone from the next list, so an older backup does not bring it back. One whose time is over does not count.
delete from private.recovery_doubts where kind = 'account';
update private.recovery_doubts set until = now() - interval '1 minute';
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
select is((select l -> 'held' from list), '[]', 'settled or over: not on the list');
select is(pg_temp.second(true, false), 'accounts 2 guests 2 requests 1 flags 2 0', 'and not kept back again');

-- Fourth review, finding 4. Whoever confirms after the restore is not kept back any longer: not on the next
-- list, not for the operator. A case stays, also of the same account.
select pg_temp.as_backup();
select pg_temp.doubtful();
delete from private.recovery_doubts;
insert into private.recovery_doubts (kind, id) values ('account', pg_temp.id('3001')), ('account', pg_temp.id('3002')), ('case', pg_temp.id('3001')),
  ('request', pg_temp.id('94')), ('request', pg_temp.id('95'));
create function pg_temp.kept() returns text language sql as $$
  select string_agg(d.kind || ' ' || right(d.id::text, 4), ', ' order by d.kind, d.id) from private.recovery_doubts d; $$;
create function pg_temp.on_list() returns text language sql as $$
  select string_agg((x ->> 0) || ' ' || right(x ->> 1, 4), ', ' order by x ->> 0, x ->> 1) from jsonb_array_elements(private.deletion_list() -> 'held') x; $$;
select is(pg_temp.on_list(), 'account 3001, account 3002, case 3001, request 0094, request 0095', 'nobody has confirmed: all of them are on the list');
update auth.users set email_confirmed_at = now() where id = pg_temp.id('3001');
update private.support_requests set confirmed_at = now() where id = pg_temp.id('94');
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
select is((select string_agg((x ->> 0) || ' ' || right(x ->> 1, 4), ', ' order by x ->> 0, x ->> 1) from list, jsonb_array_elements(l -> 'held') x), 'account 3002, case 3001, request 0095', 'confirmed: only that line is gone from the next list');
select is(pg_temp.kept(), 'account 3002, case 3001, request 0095', 'and for the operator');
select is(pg_temp.on_list(), 'account 3002, case 3001, request 0095', 'once more: nothing else goes');
-- An older backup, where both are still unconfirmed.
select pg_temp.as_backup();
select pg_temp.doubtful();
delete from private.recovery_doubts;
select private.recovery_close();
select private.recovery_reapply(l) from list;
select is((select string_agg(d.kind || ' ' || right(d.id::text, 4), ', ' order by d.kind, d.id) from private.recovery_doubts d where d.until is null and d.id in (pg_temp.id('3001'), pg_temp.id('3002'), pg_temp.id('94'), pg_temp.id('95'))),
  'account 3001, account 3002, case 3001, request 0094, request 0095', 'the protection is there again, without an end');
select private.recovery_open();
delete from private.recovery_doubts;

-- R3. The 12 months of a help request run from its final closure, also if the backup knows an earlier one:
-- closed again by the author, closed by itself after 14 days, closed with its account, closed for the first time.
create function pg_temp.closed_requests() returns void language sql as $$
  delete from private.support_requests;
  insert into private.support_requests (id, ref, user_id, locale, category, priority, status, words, created_at, confirmed_at, closed_at, resolved_at)
  select pg_temp.id('8' || n), 'GAU-2020-3208' || n, pg_temp.id('100' || case n when 3 then 4 else 1 end), 'en', 'other', 'normal',
    case n when 2 then 'resolved' when 4 then 'review' else 'closed' end, '\x00', now() - interval '13 months', now(),
    case when n not in (2, 4) then now() - interval '350 days' end, case when n <> 4 then now() - interval '350 days' end
  from generate_series(1, 5) n; $$;
create function pg_temp.ends() returns text language sql as $$
  select string_agg(coalesce(((private.support_closed_at(r) - now()) / 1)::text, 'open'), ' ' order by r.id) from private.support_requests r; $$;
select pg_temp.closed_requests();
update private.support_requests set status = 'review', closed_at = null, resolved_at = null where id <> pg_temp.id('84');
update private.support_requests set status = 'closed', closed_at = now() - interval '1 day', resolved_at = now() - interval '2 days' where id in (pg_temp.id('81'), pg_temp.id('84'));
update private.support_requests set status = 'resolved', resolved_at = now() - interval '15 days' where id = pg_temp.id('82');
create temp table before_delete as select * from public.profiles where id = pg_temp.id('1004');
delete from auth.users where id = pg_temp.id('1004');
select is(pg_temp.ends(), '-1 days -1 days 00:00:00 -1 days open', 'the final closures');
select private.recovery_close('source');
update list set l = private.deletion_list();
select private.recovery_open();
select tests.create_user(pg_temp.id('1004'), 'reader-320-4@example.test', 'Placeholder Reader 4');
select pg_temp.closed_requests();
delete from private.deletion_records;
select is(pg_temp.ends(), '-350 days -336 days -350 days open -350 days', 'the backup knows earlier ones');
select pg_temp.as_backup();
select private.recovery_close();
-- Fourth review, finding 2: a list that says two things about one request, both other than the backup. Before,
-- one of the two was taken, without a word.
create temp table as_was as select to_jsonb(r) as r from private.support_requests r;
select is(pg_temp.code(format('select private.recovery_reapply(%L::jsonb)', pg_temp.whole(l || jsonb_build_object('requests',
  (l -> 'requests') || jsonb_build_array(jsonb_build_array(pg_temp.id('81'), 'review', null, null, false)))))), '22023 This list is damaged.', 'two states of one request: refused') from list;
select is(pg_temp.code(format('select private.recovery_reapply(%L::jsonb)', pg_temp.whole(jsonb_set(l, '{requests,0,2}', '"invalid"')))), '22023 This list is damaged.', 'a day that is none: refused') from list;
select results_eq($$ select to_jsonb(r) from private.support_requests r order by r.id $$, $$ select r from as_was order by r ->> 'id' $$, 'and no request was touched');
select ok((select reconciled_at is null and applied_seq is null from private.site_settings), 'nor is it noted as applied');
update told set r = (select private.recovery_reapply(l) from list);
select private.recovery_open();
select is(pg_temp.ends(), '-1 days -1 days 00:00:00 -1 days open', 'as in the old database, to the very moment');
select is((select r ->> 'requests_reopened' || ' ' || (r ->> 'requests_corrected') from told), '1 5', 'and it says so');
select is((select user_id from private.support_requests where id = pg_temp.id('83')), null, 'without the account that is gone');

-- Fifth review (1 January 2027), finding 4: the deletion of an account comes from a note, so it is newer than the
-- list, on which the account's requests still have their sender. They end as in the old database: closed on the
-- day the account went, but one that had been closed before, by the author or by itself, on that day. Before,
-- the older words of the list opened them again, without anybody they belong to.
select pg_temp.as_backup();
delete from private.support_requests; delete from private.deletion_records;
insert into private.support_requests (id, ref, user_id, locale, category, priority, status, words, created_at, confirmed_at, closed_at, resolved_at)
  select pg_temp.id('7' || n), 'GAU-2020-3207' || n, case when n < 7 then pg_temp.id('1002') end, 'en', 'other', 'normal', st, decode('0' || n, 'hex'), now() - interval '2 months', now() - interval '2 months', cl, re
  from (values (1, 'review', null::timestamptz, null::timestamptz), (2, 'resolved', null, now() - interval '5 days'), (3, 'resolved', null, now() - interval '30 days'),
    (4, 'closed', now() - interval '20 days', now() - interval '25 days'), (5, 'closed', now() - interval '20 days', now() - interval '20 days'), (6, 'submitted', null, null),
    -- Without a sender already, and opened again by the author after the backup.
    (7, 'closed', now() - interval '40 days', now() - interval '40 days')) v(n, st, cl, re);
create temp table before_note as select * from private.support_requests;
update private.support_requests set status = 'review', closed_at = null, resolved_at = null where id in (pg_temp.id('75'), pg_temp.id('77'));
update private.support_requests set status = 'resolved', resolved_at = now() - interval '15 days' where id = pg_temp.id('76');
create temp table with_note as select l || jsonb_build_object('sum', private.list_sum(l)) as l from (
  select (x - 'sum') || jsonb_build_object('records', (x -> 'records') || jsonb_build_array(jsonb_build_array('account', pg_temp.id('1002'), now() - interval '1 hour'))) as l
  from (select private.deletion_list() as x) y) z;
delete from private.support_requests; insert into private.support_requests select * from before_note;
delete from private.deletion_records;
update private.site_settings set list_seq = list_seq - 1;
select private.recovery_close();
create function pg_temp.told_ends() returns text language sql as $$
  select string_agg(concat_ws(' ', r.status, coalesce(((private.support_closed_at(r) - now()) / 1)::text, 'open'), case when r.user_id is not null then 'sender' end), ', ' order by r.id) from private.support_requests r; $$;
select private.recovery_reapply(l, true) from with_note;
select is(pg_temp.told_ends(), 'closed -01:00:00, closed -01:00:00, closed -16 days, closed -20 days, closed -01:00:00, closed -1 days, review open', 'the requests of an account that a note says is deleted');
select ok(not exists (select 1 from auth.users u where u.id = pg_temp.id('1002')), 'the account is gone');
select private.recovery_reapply(l, true) from with_note;
select is(pg_temp.told_ends(), 'closed -01:00:00, closed -01:00:00, closed -16 days, closed -20 days, closed -01:00:00, closed -1 days, review open', 'applied twice: the same');
select private.recovery_open(true);
-- What the restored copy says itself: without their sender, so the next restore takes these days as they are.
select is((select string_agg((x ->> 1) || ' ' || (x ->> 4), ', ' order by x ->> 0) from jsonb_array_elements(private.deletion_list() -> 'requests') x),
  'closed true, closed true, closed true, closed true, closed true, closed true, review true', 'its own list says that their sender is gone');

-- R2. Whichever step was left out: no period ends in a restored copy, before or after it opens.
select pg_temp.as_backup();
select private.recovery_close();
update private.site_settings set retention_enabled = true;
select private.recovery_reapply(l) from list;
select is((select retention_enabled from private.site_settings), false, 'off with the list');
update private.site_settings set retention_enabled = true;
select private.recovery_open();
select is((select retention_enabled from private.site_settings), false, 'and once more when it opens');
update private.site_settings set retention_enabled = true;
select private.recovery_close('source');
select private.recovery_open();
select is((select retention_enabled from private.site_settings), true, 'the old database that opens again keeps its own');
update private.site_settings set retention_enabled = false;

-- Question 6: what was to appear by itself, and a deleted work with several chapters.
update public.works set status = 'published', deleted_at = null, access_level = 'public' where slug like 'placeholder-320-%';
insert into public.work_sections (id, work_id, position, slug, status, title, published_doc, published_at)
select pg_temp.id('7' || n), pg_temp.id('b1'), n, 'placeholder-many-' || n, 'published', 'Placeholder', '{"type":"doc","content":[]}', now() from generate_series(1, 3) n;
insert into public.collections (id, kind, status, slug, lang, title, published_at) values (pg_temp.id('65'), 'collection', 'published', 'placeholder-320-c5', 'en', 'Placeholder', now());
insert into public.collection_items (collection_id, work_id, position) values (pg_temp.id('65'), pg_temp.id('b1'), 1), (pg_temp.id('65'), pg_temp.id('b2'), 2);
select private.recovery_close('source');
update list set l = private.deletion_list();
-- b1 and its chapters were deleted for good; b2 was planned for another day; b3 is published, but still planned in the backup.
update list set l = l || jsonb_build_object('works', (select jsonb_agg(case when x ->> 0 = pg_temp.id('b2')::text then jsonb_set(x, '{1}', '"scheduled"') else x end) from jsonb_array_elements(l -> 'works') x where x ->> 0 <> pg_temp.id('b1')::text),
  'chapters', (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(l -> 'chapters') x where x ->> 0 not like '%-32000000007_'));
update list set l = pg_temp.whole(l);
select private.recovery_open();
update public.works set status = 'scheduled', scheduled_for = now() + interval '1 day' where id in (pg_temp.id('b2'), pg_temp.id('b3'));
select pg_temp.as_backup();
select private.recovery_close();
select private.recovery_reapply(l) from list;
select private.recovery_open();
select results_eq($$ select status::text, scheduled_for from public.works where id in (pg_temp.id('b2'), pg_temp.id('b3')) $$, $$ values ('draft', null::timestamptz), ('draft', null) $$, 'nothing appears by itself after a restore: the author sets the time again');
select is((select count(*)::integer from public.work_sections where work_id = pg_temp.id('b1') and status = 'draft' and deleted_at is not null), 3, 'every chapter of a deleted work is in the Trash, none is lost');
select tests.as_anon();
select is((select count(*)::integer from public.work_sections where work_id = pg_temp.id('b1')) + (select count(*)::integer from public.collection_items i where i.collection_id = pg_temp.id('65') and i.work_id = pg_temp.id('b1')), 0, 'a visitor sees neither them nor their place in a collection');
select tests.as_owner();

select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select throws_ok($$ select private.next_list(false) $$, '42501', null, 'none of it through the API');
select throws_ok($$ select private.recovery_reapply('{}', true) $$, '42501', null, 'nor this');
select throws_ok($$ select private.policies_put_back('[]') $$, '42501', null, 'nor a policy');
select throws_ok($$ select private.recovery_usage('{}') $$, '42501', null, 'nor who may come in');
select throws_ok($$ select * from private.recovery_doubts $$, '42501', null, 'nor who is in doubt');
select tests.as_owner();
select * from finish();
rollback;
