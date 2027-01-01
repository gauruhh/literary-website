-- Migration 20261231120000 (RECOVER-03): a deletion is known outside before the reader is told. Made-up
-- accounts, works and texts only.
begin;
select no_plan();
create function pg_temp.id(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-33000000' || lpad(p, 4, '0'))::uuid; $$;
select tests.create_user(pg_temp.id('a'), 'admin-330@example.test', 'Placeholder Admin');
select tests.make_admin(pg_temp.id('a'));
select tests.create_user(pg_temp.id('100' || n), 'reader-330-' || n || '@example.test', 'Placeholder Reader ' || n) from generate_series(1, 3) n;
select tests.create_work(pg_temp.id('b1'), 'placeholder-330');
select private.set_server_key(repeat('ef', 32));
delete from private.deletion_records;
update private.site_settings set numbered = 0;
create function pg_temp.key(p boolean) returns void language sql as $$
  select set_config('request.headers', case when p then json_build_object('x-site-key', repeat('ef', 32))::text else '{}' end, true); $$;
create function pg_temp.numbers(p_note jsonb) returns text language sql as $$
  select string_agg((r ->> 0) || ' ' || (r ->> 1) || ' ' || right(r ->> 2, 2), ', ' order by n) from jsonb_array_elements(p_note #> '{note,records}') with ordinality x(r, n); $$;
create function pg_temp.self() returns uuid language sql as $$ select histories[cardinality(histories)] from private.site_settings; $$;
create function pg_temp.waiting() returns text language sql as $$
  select string_agg(d.number::text, ' ' order by d.number) from private.open_deletions() d; $$;

-- ── Who may ask ───────────────────────────────────────────────────────────────────────────
select pg_temp.key(false);
select tests.as_anon();
select throws_ok($$ select public.recovery_note() $$, '42501', null, 'not without the server''s key');
select throws_ok($$ select public.recovery_noted(gen_random_uuid(), array[1]) $$, '42501', null, 'nor the note about it');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select throws_ok($$ select public.recovery_note() $$, '42501', null, 'not in a browser, not even the author''s');
select throws_ok($$ select private.number_deletions() $$, '42501', null, 'the parts neither');
select tests.as_anon();
select pg_temp.key(true);
select is(public.recovery_note(), null, 'the site''s server: nothing deleted, nothing to say');
select tests.as_owner();

-- ── A note ────────────────────────────────────────────────────────────────────────────────
insert into public.comments (id, work_id, user_id, body)
  select pg_temp.id('c' || n), pg_temp.id('b1'), pg_temp.id('100' || n), 'Placeholder comment ' || n from generate_series(1, 3) n;
delete from public.comments where id = pg_temp.id('c1');
select tests.as_anon();
create temp table one as select public.recovery_note() as c;
select tests.as_owner();
select is(pg_temp.numbers(c), '1 comment c1', 'the deletion, with its number') from one;
select is(c -> 'more', 'false'::jsonb, 'all of them') from one;
select is(c #> '{note,seq}', '1'::jsonb, 'up to which number') from one;
select is(c #> '{note,histories}', (select to_jsonb(histories) from private.site_settings), 'of this database') from one;
select is(concat_ws(' ', c #>> '{note,began}', c #>> '{note,lists}'), (select concat_ws(' ', to_jsonb(began)::text, list_seq) from private.site_settings), 'where it began, and its last list') from one;
select ok(c::text !~* 'placeholder|example', 'no name, address or text') from one;

-- The first note did not arrive. The next one makes up for it.
delete from public.comments where id = pg_temp.id('c2');
create temp table two as select private.recovery_note() as c;
select is(pg_temp.numbers(c), '1 comment c1, 2 comment c2', 'a later note also holds what is still open') from two;
select private.recovery_noted(pg_temp.self(), array[2, 2, 77]);
select is(pg_temp.waiting(), '1', 'only what has arrived is done, and a number that does not exist is nothing');
select private.recovery_noted(pg_temp.self(), array[1]);
select is(private.recovery_note(), null, 'both have arrived: nothing to say');
select throws_ok(format('select private.recovery_noted(gen_random_uuid(), %s)', x), '22023', null, 'refused: ' || x)
  from unnest(array['null', 'array[]::bigint[]', 'array[1, null]', 'array(select generate_series(1, 201))']) x;

-- ── With the list ─────────────────────────────────────────────────────────────────────────
delete from public.comments where id = pg_temp.id('c3');
create temp table l1 as select private.recovery_copy() as c;
select is(c #> '{list,numbered}', '3'::jsonb, 'the list says up to which number it knows them') from l1;
select is(c #>> '{list,sum}', private.list_sum(c -> 'list'), 'and that is part of its sum') from l1;
select is(private.list_fault(c -> 'list'), null, 'migration 32 takes it') from l1;
select is(pg_temp.waiting(), '3', 'on a list that is on its way: still open');
insert into private.deletion_records (kind, id) values ('comment', pg_temp.id('c9'));
create temp table l2 as select private.recovery_copy() as c;
select private.recovery_copied((c #>> '{list,histories,-1}')::uuid, (c ->> 'seq')::bigint, c ->> 'sha256') from l1;
select is(pg_temp.waiting(), '4', 'the first list has arrived: only what came after it is open');
select private.recovery_copied((c #>> '{list,histories,-1}')::uuid, (c ->> 'seq')::bigint, c ->> 'sha256') from l2;
select is(private.recovery_note(), null, 'the second one, too: no note is needed');
-- A list for GitHub is no copy that has arrived here.
insert into private.deletion_records (kind, id) values ('reaction', pg_temp.id('71'));
select private.deletion_list();
select is(pg_temp.waiting(), '5', 'the list for GitHub closes nothing');

-- ── Many at once ──────────────────────────────────────────────────────────────────────────
insert into private.deletion_records (kind, id, deleted_at)
  select 'comment', gen_random_uuid(), now() - n * interval '1 minute' from generate_series(1, 250) n;
create temp table many as select private.recovery_note() as c;
select is(jsonb_array_length(c #> '{note,records}'), 200, 'at most 200 in one') from many;
select is(c -> 'more', 'true'::jsonb, 'and it says that there are more') from many;
select private.recovery_noted(pg_temp.self(), array(select (r ->> 0)::bigint from many, jsonb_array_elements(c #> '{note,records}') r));
select is((select jsonb_array_length(c #> '{note,records}') || ' ' || (c ->> 'more') from (select private.recovery_note() c) x), '51 false', 'the next one has the rest');
select is((select count(*) || ' ' || min(number) || ' ' || max(number) from private.deletion_records), '255 1 255', 'without a gap');

-- ── The Studio ────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select ok(public.backup_state() ->> 'waiting' is not null, 'since when something is open');
select ok(public.backup_state() ->> 'checked' is not null, 'and when the copy was last known to be right');
select tests.as_owner();
update private.site_settings set copy_checked_at = null;
create temp table l3 as select private.recovery_copy() as c;
select private.recovery_copied((c #>> '{list,histories,-1}')::uuid, (c ->> 'seq')::bigint, c ->> 'sha256') from l3;
update private.site_settings set copy_checked_at = null;
select is(private.recovery_copy(), null, 'nothing has changed');
select isnt((select copy_checked_at from private.site_settings), null, 'that counts as looked at');
select tests.authenticate_as(pg_temp.id('a'), 'aal2');
select is(public.backup_state() -> 'waiting', 'null'::jsonb, 'nothing is open');
select tests.as_owner();

-- ── A restored copy ───────────────────────────────────────────────────────────────────────
-- Whose list knew nothing of the last deletion: the note says it, and it is applied like the rest.
insert into public.comments (id, work_id, user_id, body) values (pg_temp.id('d1'), pg_temp.id('b1'), pg_temp.id('1001'), 'Placeholder comment');
create temp table late as select private.deletion_list() as l;
update late set l = jsonb_set(l, '{records}', (l -> 'records') || jsonb_build_array(jsonb_build_array('comment', pg_temp.id('d1'), now())));
update late set l = l || jsonb_build_object('sum', private.list_sum(l));
update private.site_settings set list_seq = 0;
select private.recovery_close();
select throws_ok($$ select private.recovery_note() $$, '55000', null, 'no notes from a closed database');
select is(private.recovery_reapply(l, true) -> 'comment', '1'::jsonb, 'the comment had come back') from late;
select ok(not exists (select 1 from public.comments where id = pg_temp.id('d1')), 'and is gone');
select private.recovery_open(true);
select is((select numbered from private.site_settings), 0::bigint, 'the new database counts anew');
select is((select count(*) from private.open_deletions()), (select count(*) from private.deletion_records), 'and nothing of it is known outside yet');
select is(private.recovery_note() #> '{note,records,0,0}', '1'::jsonb, 'its first note begins with number 1');
-- ── A receipt that comes in the middle (fifth review, finding 2) ──────────────────────────
-- 201 are open. After the note has taken the first 200, and before it says whether that is all of them, an earlier
-- note with number 1 is confirmed. "more" was false then, and whoever had deleted number 201 was told that it is
-- recorded. Here the function that both looks use confirms it, right after the first look.
create function pg_temp.open(p_count integer) returns void language sql as $$
  delete from private.deletion_records; update private.site_settings set numbered = 0, copy_seq = list_seq;
  insert into private.deletion_records (kind, id, deleted_at) select 'comment', gen_random_uuid(), now() - (p_count - n) * interval '1 second' from generate_series(1, p_count) n;
  select private.number_deletions(); $$;
create function pg_temp.says(c jsonb) returns text language sql as $$ select concat_ws(' ', c ->> 'more', jsonb_array_length(c #> '{note,records}'), c #>> '{note,seq}'); $$;
alter function private.open_deletions() rename to open_deletions_as_it_is;
create temp sequence looks;
create function private.open_deletions() returns setof private.deletion_records language plpgsql as $$
begin
  return query select * from private.open_deletions_as_it_is();
  if nextval('pg_temp.looks') = 1 then
    update private.deletion_records set noted_at = now() where number = 1;
  end if;
end; $$;
create function pg_temp.with_receipt(p_count integer) returns text language plpgsql as $$
begin
  perform pg_temp.open(p_count); perform setval('pg_temp.looks', 1, false);
  return pg_temp.says(private.recovery_note());
end; $$;
select is(pg_temp.with_receipt(n), says, n || ' open, and one confirmed in the middle')
  from (values (199, 'false 199 199'), (200, 'false 200 200'), (201, 'true 200 200'), (401, 'true 200 200')) v(n, says);
drop function private.open_deletions();
alter function private.open_deletions_as_it_is() rename to open_deletions;
select pg_temp.open(201);
create temp table first_of_two as select private.recovery_note() as c;
select private.recovery_noted(pg_temp.self(), array[1]);
select is(pg_temp.says(private.recovery_note()), 'false 200 201', 'the next note has the newest, and says so');
select private.recovery_noted(pg_temp.self(), array(select (r ->> 0)::bigint from first_of_two, jsonb_array_elements(c #> '{note,records}') r));
select is(pg_temp.waiting(), '201', 'a receipt that comes late closes what its note had, nothing else');

-- A receipt from another database (review question 4): sent before a restore, it arrives after it.
select pg_temp.open(2);
select private.recovery_noted(gen_random_uuid(), array[1, 2]);
select is(pg_temp.waiting(), '1 2', 'says nothing about the numbers of this one');
select throws_ok($$ select private.recovery_noted(null, array[1]) $$, '22023', null, 'and one without its database is none');
create temp table seen as select list_seq, began, copy_seq, copy_sha256, copied_at from private.site_settings;
update private.site_settings set began = array[list_seq], list_seq = list_seq + 2, copy_seq = null;
select is(private.recovery_copied(pg_temp.self(), (select list_seq from seen), repeat('ab', 32)), false, 'refused');
select is((select copy_seq from private.site_settings), null, 'nor does the receipt of a list from before this database began');
-- Sixth review, R1: two databases restored from one backup give out the same number, each for a list of its own.
select is(private.recovery_copied(gen_random_uuid(), (select list_seq + 1 from seen), repeat('cd', 32)), false, 'the receipt of another database is refused, whatever its number');
select is((select copy_seq from private.site_settings) is null and pg_temp.waiting() = '1 2', true, 'and closes nothing here');
select throws_ok(format('select private.recovery_copied(%s)', x), '22023', null, 'refused: ' || x)
  from unnest(array['null, 1, repeat(''a'', 64)', 'pg_temp.self(), null, repeat(''a'', 64)', 'pg_temp.self(), 1, null', 'pg_temp.self(), 1, ''x''']) x;
select is(private.recovery_copied(pg_temp.self(), (select list_seq + 1 from seen), repeat('ab', 32)), true, 'its own is taken');
select is((select x.copy_seq - seen.list_seq from private.site_settings x, seen), 1::bigint, 'its own does');
select is(private.recovery_copied(pg_temp.self(), (select list_seq + 2 from seen), repeat('ef', 32)), true, 'and the next');
select is(private.recovery_copied(pg_temp.self(), (select list_seq + 1 from seen), repeat('ab', 32)), true, 'one that is late has arrived as well');
select is((select (x.copy_seq - seen.list_seq) || ' ' || encode(x.copy_sha256, 'hex') from private.site_settings x, seen), '2 ' || repeat('ef', 32), 'and changes nothing');
update private.site_settings x set list_seq = seen.list_seq, began = seen.began, copy_seq = seen.copy_seq, copy_sha256 = seen.copy_sha256, copied_at = seen.copied_at from seen;

-- ── A deletion that is finished in the middle ─────────────────────────────────────────────
-- Each statement of a function sees what was finished before it. So a deletion can appear after the numbers were
-- given and before the note or the list is put together. Here a trigger does it, at exactly that moment.
delete from private.deletion_records;
update private.site_settings set numbered = 0, copy_seq = list_seq;
create function pg_temp.meanwhile() returns trigger language plpgsql as $$
begin
  insert into private.deletion_records (kind, id) values ('comment', pg_temp.id('e' || new.numbered)) on conflict do nothing;
  return null;
end; $$;
insert into private.deletion_records (kind, id) values ('comment', pg_temp.id('d1'));
create trigger zz_meanwhile after update of numbered on private.site_settings for each row when (new.numbered > old.numbered) execute function pg_temp.meanwhile();
create temp table mid as select private.recovery_note() as c;
select is(jsonb_array_length(c #> '{note,records}') || ', ' || pg_temp.numbers(c), '1, 1 comment d1', 'a note holds only what has a number') from mid;
select is(c #> '{note,seq}', '1'::jsonb, 'and says so') from mid;
select private.recovery_noted(pg_temp.self(), array[1]);
drop trigger zz_meanwhile on private.site_settings;
select is(pg_temp.numbers(private.recovery_note()), '2 comment e1', 'the other one is on the next note');
-- The same while a list is written.
insert into private.deletion_records (kind, id) values ('comment', pg_temp.id('d3'));
create trigger zz_meanwhile after update of numbered on private.site_settings for each row when (new.numbered > old.numbered) execute function pg_temp.meanwhile();
create temp table mid_list as select private.recovery_copy() as c;
drop trigger zz_meanwhile on private.site_settings;
select private.recovery_copied((c #>> '{list,histories,-1}')::uuid, (c ->> 'seq')::bigint, c ->> 'sha256') from mid_list;
select is(c #> '{list,numbered}', '3'::jsonb, 'a list says up to which number it knows them') from mid_list;
select is(pg_temp.numbers(private.recovery_note()), '4 comment e3', 'what had no number yet is still open, so after a loss no number is missing between the list and the notes');

select * from finish();
rollback;
