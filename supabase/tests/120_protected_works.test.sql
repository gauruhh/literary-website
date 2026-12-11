-- Phase 5 C7 · migration 20261212120000_protected_works: protected works (option R), access
-- keys, grants, limits and alerts, the catalogue allow-list, and compatibility of the
-- administrator's existing functions. Fabricated users, placeholder text and placeholder keys
-- only (never literary content, never a real key).
begin;
select no_plan();

-- ── Fixtures (as the owner) ─────────────────────────────────────────────────────────────
select tests.create_user('c7000000-0000-0000-0000-0000000000a1', 'c7-a@example.test', 'Placeholder C7 Reader A');
select tests.create_user('c7000000-0000-0000-0000-0000000000a2', 'c7-b@example.test', 'Placeholder C7 Reader B');
select tests.create_user('c7000000-0000-0000-0000-0000000000a3', 'c7-c@example.test', 'Placeholder C7 Unconfirmed', false);
select tests.create_user('c7000000-0000-0000-0000-0000000000a4', 'c7-d@example.test', 'Placeholder C7 Reader D');
select tests.create_user('c7000000-0000-0000-0000-0000000000a5', 'c7-e@example.test', 'Placeholder C7 Reader E');
select tests.create_user('c7000000-0000-0000-0000-0000000000a6', 'c7-f@example.test', 'Placeholder C7 Reader F');
select tests.create_user('c7000000-0000-0000-0000-0000000000a7', 'c7-g@example.test', 'Placeholder C7 Reader G');
select tests.create_user('c7000000-0000-0000-0000-0000000000a8', 'c7-h@example.test', 'Placeholder C7 Reader H');
select tests.create_user('c7000000-0000-0000-0000-0000000000aa', 'c7-admin@example.test');
select tests.make_admin('c7000000-0000-0000-0000-0000000000aa');

select tests.create_work('c7000000-0000-0000-0000-0000000000b1', 'placeholder-c7-protected');
select tests.create_work('c7000000-0000-0000-0000-0000000000b2', 'placeholder-c7-public');
select tests.create_work('c7000000-0000-0000-0000-0000000000b3', 'placeholder-c7-draft', 'draft');
insert into public.work_sections (id, work_id, position, slug, status, title, published_doc, published_at)
values ('c7000000-0000-0000-0000-0000000000c1', 'c7000000-0000-0000-0000-0000000000b1', 1, 'one',
        'published', 'Placeholder C7 Chapter', tests.doc(), now());

-- A PDF work with a catalogue cover and a PDF, each with a served copy.
insert into public.works (id, kind, status, slug, lang, title, published_doc, published_version, published_at, pdf_download_allowed)
values ('c7000000-0000-0000-0000-0000000000b4', 'pdf', 'published', 'placeholder-c7-pdf', 'en',
        'Placeholder C7 PDF work', tests.doc(), 1, now(), true);
insert into public.work_drafts (work_id, title, doc)
values ('c7000000-0000-0000-0000-0000000000b4', 'Placeholder C7 PDF draft', tests.doc());
insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, sha256)
values
  ('c7000000-0000-0000-0000-0000000000d1', 'image', 'original', 'c7000000-0000-0000-0000-0000000000b4', null,
   'originals/c7000000-0000-0000-0000-0000000000d1.png', 'image/png', 10, repeat('a', 64)),
  ('c7000000-0000-0000-0000-0000000000d2', 'pdf', 'original', 'c7000000-0000-0000-0000-0000000000b4', null,
   'originals/c7000000-0000-0000-0000-0000000000d2.pdf', 'application/pdf', 10, repeat('b', 64));
insert into public.media (id, kind, role, work_id, original_id, private_path, mime, bytes, width, height, pages, sha256)
values
  ('c7000000-0000-0000-0000-0000000000e1', 'image', 'variant', 'c7000000-0000-0000-0000-0000000000b4',
   'c7000000-0000-0000-0000-0000000000d1', 'derived/c7000000-0000-0000-0000-0000000000e1.webp', 'image/webp', 10, 400, 600, null, repeat('c', 64)),
  ('c7000000-0000-0000-0000-0000000000e2', 'pdf', 'variant', 'c7000000-0000-0000-0000-0000000000b4',
   'c7000000-0000-0000-0000-0000000000d2', 'derived/c7000000-0000-0000-0000-0000000000e2.pdf', 'application/pdf', 10, null, null, 2, repeat('d', 64));
update public.works set cover_media_id = 'c7000000-0000-0000-0000-0000000000d1',
                        pdf_media_id = 'c7000000-0000-0000-0000-0000000000d2'
  where id = 'c7000000-0000-0000-0000-0000000000b4';

-- ── Structure and privileges ────────────────────────────────────────────────────────────
select is((select access_level from public.works where id = 'c7000000-0000-0000-0000-0000000000b2'),
  'public'::public.access_level, 'new works are public by default');
select is((select count(*)::integer from public.works where access_level <> 'public'), 0,
  'every existing work is public after the migration');
select ok(not has_column_privilege('authenticated', 'public.works', 'access_level', 'update')
          and not has_column_privilege('authenticated', 'public.works', 'access_level', 'insert'),
  'the level cannot be written through the Data API');
select ok(not has_table_privilege('authenticated', 'private.work_access_keys', 'select')
          and not has_table_privilege('authenticated', 'private.work_access_grants', 'select')
          and not has_table_privilege('authenticated', 'private.work_key_failures', 'select')
          and not has_table_privilege('anon', 'private.work_access_keys', 'select'),
  'keys, grants and failures are not readable through the API');
select is_empty($$
  select table_schema || '.' || table_name || '.' || column_name
  from information_schema.columns
  where ((table_schema = 'public' and table_name = 'works')
         or (table_schema = 'private' and table_name in ('work_access_grants', 'work_key_failures', 'rate_events')))
    and column_name ~* '(key|secret|plain)' and column_name <> 'key_version'
$$, 'no column next to the access data can hold a plaintext key');
select set_eq($$
  select column_name::text from information_schema.columns
  where table_schema = 'private' and table_name = 'work_access_keys' $$,
  array['work_id', 'key_hash', 'key_version', 'unlock_paused', 'set_at', 'set_by'],
  'the key table holds a hash and its metadata only');
select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('catalogue_works', 'redeem_work_key', 'work_access_state', 'my_work_grants',
                      'set_work_access_level', 'change_work_access_key', 'revoke_work_access_key',
                      'revoke_work_access_grant', 'set_work_unlock_paused', 'admin_work_access',
                      'admin_work_access_grants')
    and p.prosecdef $$,
  'every new public function is SECURITY INVOKER');
select ok(has_function_privilege('anon', 'public.catalogue_works(uuid[], text[])', 'execute'),
  'visitors can read the catalogue');
select ok(not has_function_privilege('anon', 'public.redeem_work_key(uuid, text)', 'execute')
          and not has_function_privilege('anon', 'public.set_work_access_level(uuid, public.access_level, text, boolean)', 'execute')
          and not has_function_privilege('anon', 'public.work_access_state(uuid)', 'execute'),
  'visitors cannot redeem keys or call the access functions');

-- ── Key rules (D6): characters, bytes, variety, no truncation ───────────────────────────
select throws_ok($$ select private.check_access_key('c7000000-0000-0000-0000-0000000000b1', 'Short-key-1') $$,
  '22023', 'A key needs at least 12 characters.', '11 characters are refused');
select is(private.check_access_key('c7000000-0000-0000-0000-0000000000b1', 'Short-key-12'), 'Short-key-12',
  '12 characters are accepted');
select is(octet_length(private.check_access_key('c7000000-0000-0000-0000-0000000000b1', 'abcde1' || repeat('x', 66))), 72,
  '72 bytes are accepted');
select throws_ok($$ select private.check_access_key('c7000000-0000-0000-0000-0000000000b1', 'abcde1' || repeat('x', 67)) $$,
  '22023', 'A key can be at most 72 bytes (a Devanagari character takes 3).',
  '73 bytes are refused, never truncated');
select is(char_length(private.check_access_key('c7000000-0000-0000-0000-0000000000b1', 'कखगघङ१' || repeat('क', 18))), 24,
  '24 Devanagari characters (72 bytes) are accepted');
select throws_ok($$ select private.check_access_key('c7000000-0000-0000-0000-0000000000b1', 'कखगघङ१' || repeat('क', 19)) $$,
  '22023', 'A key can be at most 72 bytes (a Devanagari character takes 3).',
  '25 Devanagari characters (75 bytes) are refused');
select throws_ok($$ select private.check_access_key('c7000000-0000-0000-0000-0000000000b1', 'abcabcabcabc') $$,
  '22023', 'A key needs at least 5 different characters.', 'too few different characters are refused');
select throws_ok($$ select private.check_access_key('c7000000-0000-0000-0000-0000000000b1', '123456789012') $$,
  '22023', 'A key needs two kinds of characters: letters, digits or other characters.',
  'digits only are refused');
select throws_ok($$ select private.check_access_key('c7000000-0000-0000-0000-0000000000b1', 'x-placeholder-c7-protected') $$,
  '22023', 'A key cannot contain the work''s title or address.', 'a key containing the address is refused');
select throws_ok($$ select private.check_access_key('c7000000-0000-0000-0000-0000000000b1', ' Leading-space-1') $$,
  '22023', null, 'leading spaces are refused');
select is(private.check_access_key('c7000000-0000-0000-0000-0000000000b1', 'Cafe' || U&'\0301' || '-key-2026'),
  'Caf' || U&'\00e9' || '-key-2026', 'keys are NFC-normalised');

-- ── Setting the level (D9, D10) ─────────────────────────────────────────────────────────
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select public.set_work_access_level('c7000000-0000-0000-0000-0000000000b1', 'protected', 'Placeholder-Key-01', true) $$,
  '42501', null, 'readers cannot change the level');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal1');
select throws_ok($$ select public.set_work_access_level('c7000000-0000-0000-0000-0000000000b1', 'protected', 'Placeholder-Key-01', true) $$,
  '42501', null, 'the administrator needs aal2');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.set_work_access_level('c7000000-0000-0000-0000-0000000000b1', 'protected', 'Placeholder-Key-01') $$,
  '22023', 'Confirm that copies made while the work was public cannot be recalled.',
  'D10: a public work needs the acknowledgement');
select throws_ok($$ select public.set_work_access_level('c7000000-0000-0000-0000-0000000000b1', 'protected', null, true) $$,
  '22023', 'Enter a key.', 'protecting a work needs a key');
select lives_ok($$ select public.set_work_access_level('c7000000-0000-0000-0000-0000000000b1', 'protected', 'Placeholder-Key-01', true) $$,
  'the administrator protects a work with a key');
select lives_ok($$ select public.set_work_access_level('c7000000-0000-0000-0000-0000000000b4', 'protected', 'Placeholder-Pdf-02', true) $$,
  'the administrator protects the PDF work');
select tests.as_owner();
select is((select access_level from public.works where id = 'c7000000-0000-0000-0000-0000000000b1'),
  'protected'::public.access_level, 'the work is protected');
select ok((select key_hash like '$2a$12$%' and key_hash <> 'Placeholder-Key-01'
           from private.work_access_keys where work_id = 'c7000000-0000-0000-0000-0000000000b1'),
  'only a bcrypt hash (cost 12) is stored');
select ok(exists (select 1 from public.audit_log where action = 'work.access_level_changed'
                  and entity_id = 'c7000000-0000-0000-0000-0000000000b1'),
  'the level change is audited');
select ok(not (select search_tsv @@ plainto_tsquery('english', 'text')
               from public.works where id = 'c7000000-0000-0000-0000-0000000000b1'),
  'a protected work''s search vector does not contain its text');

-- ── Without access (visitor, signed-in reader without a grant) ──────────────────────────
select tests.as_anon();
select is((select count(*)::integer from public.works where id = 'c7000000-0000-0000-0000-0000000000b1'), 0,
  'visitors cannot read a protected work''s row');
select is((select count(*)::integer from public.works where id = 'c7000000-0000-0000-0000-0000000000b2'), 1,
  'visitors still read public works');
select is((select count(*)::integer from public.work_sections where work_id = 'c7000000-0000-0000-0000-0000000000b1'), 0,
  'D5: visitors see no chapters of a protected work');
select ok(exists (select 1 from public.catalogue_works() c
                  where c.id = 'c7000000-0000-0000-0000-0000000000b1' and c.access_level = 'protected'
                    and c.title is not null and c.opening_doc is null and c.chapter_count is null),
  'the catalogue lists the protected work without text or chapter information');
select ok(exists (select 1 from public.catalogue_works() c
                  where c.id = 'c7000000-0000-0000-0000-0000000000b2' and c.opening_doc is not null),
  'the catalogue keeps the text source for public works');
select ok(not exists (select 1 from public.catalogue_works() c where c.id = 'c7000000-0000-0000-0000-0000000000b3'),
  'drafts are not listed');
select set_eq($$ select slot from public.work_served_media('c7000000-0000-0000-0000-0000000000b4') $$,
  array['cover'], 'visitors get the catalogue cover of a protected work, not its PDF');
select is((select count(*)::integer from public.media where id = 'c7000000-0000-0000-0000-0000000000e1'), 1,
  'the catalogue cover''s copy is readable without a key');
select is((select count(*)::integer from public.media where id = 'c7000000-0000-0000-0000-0000000000e2'), 0,
  'the PDF''s copy is not');
select ok(private.is_media_object_public('media-private', 'derived/c7000000-0000-0000-0000-0000000000e1.webp', '{"mimetype":"image/webp"}')
          and not private.is_media_object_public('media-private', 'derived/c7000000-0000-0000-0000-0000000000e2.pdf', '{"mimetype":"application/pdf"}'),
  'Storage serves the cover but refuses the PDF without access');

select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a2');
select is((select count(*)::integer from public.works where id = 'c7000000-0000-0000-0000-0000000000b1'), 0,
  'a reader without a grant cannot read the row');
select is(public.work_access_state('c7000000-0000-0000-0000-0000000000b1'), 'locked', 'state: locked');
select is(public.work_access_state('c7000000-0000-0000-0000-0000000000b2'), 'public', 'state: public');
select is(public.work_access_state('c7000000-0000-0000-0000-0000000000b3'), null, 'state: not listed');
select throws_ok($$ insert into public.comments (work_id, body) values ('c7000000-0000-0000-0000-0000000000b1', 'Placeholder C7 comment B.') $$,
  '42501', null, 'D4: no comment without access');
select throws_ok($$ insert into public.reactions (work_id, kind) values ('c7000000-0000-0000-0000-0000000000b1', 'loved') $$,
  '42501', null, 'D4: no reaction without access');

-- ── Redemption ──────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a3');
select throws_ok($$ select public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Placeholder-Key-01') $$,
  '42501', null, 'unconfirmed accounts cannot redeem');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal2');
select throws_ok($$ select public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Placeholder-Key-01') $$,
  '42501', null, 'D9: the administrator never enters keys');

select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a1');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'placeholder-key-01'), 'invalid',
  'keys are case-sensitive');
select tests.as_owner();
select is((select count(*)::integer from private.rate_events
           where user_id = 'c7000000-0000-0000-0000-0000000000a1' and action = 'work_key'), 1,
  'a rejected attempt is recorded (committed, not rolled back)');
select is((select count(*)::integer from private.work_key_failures
           where work_id = 'c7000000-0000-0000-0000-0000000000b1'), 1, 'the failure is counted for the work');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a1');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Placeholder-Key-01'), 'granted',
  'the right key grants access');
select is((select count(*)::integer from public.works where id = 'c7000000-0000-0000-0000-0000000000b1'), 1,
  'with a grant the row is readable');
select is((select count(*)::integer from public.work_sections where work_id = 'c7000000-0000-0000-0000-0000000000b1'), 1,
  'with a grant the chapters are readable');
select is(public.work_access_state('c7000000-0000-0000-0000-0000000000b1'), 'granted', 'state: granted');
select lives_ok($$ insert into public.comments (work_id, body) values ('c7000000-0000-0000-0000-0000000000b1', 'Placeholder C7 comment A.') $$,
  'with access a reader comments');
select lives_ok($$ insert into public.reactions (work_id, kind) values ('c7000000-0000-0000-0000-0000000000b1', 'loved') $$,
  'with access a reader reacts');
select is((select count(*)::integer from public.work_engagement where work_id = 'c7000000-0000-0000-0000-0000000000b1'), 1,
  'with access the totals are readable');
select ok(exists (select 1 from public.my_work_grants() where work_id = 'c7000000-0000-0000-0000-0000000000b1' and current),
  'the reader sees their own grant');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a2');
select is((select count(*)::integer from public.comments where work_id = 'c7000000-0000-0000-0000-0000000000b1'), 0,
  'D4: others'' comments are hidden without access');
select is((select count(*)::integer from public.work_engagement where work_id = 'c7000000-0000-0000-0000-0000000000b1'), 0,
  'D4: totals are hidden without access');
select is((select count(*)::integer from public.profiles where id = 'c7000000-0000-0000-0000-0000000000a1'), 0,
  'a commenter is not revealed through a protected work');
select is((select count(*)::integer from public.my_work_grants()), 0, 'no one else''s grants are visible');
select tests.as_anon();
select is((select count(*)::integer from public.comments where work_id = 'c7000000-0000-0000-0000-0000000000b1'), 0,
  'visitors see no comments of a protected work');

-- Every failure looks the same: public, draft and missing works answer 'invalid'.
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a5');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b2', 'Placeholder-Key-01'), 'invalid', 'a public work: invalid');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b3', 'Placeholder-Key-01'), 'invalid', 'a draft: invalid');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000ff', 'Placeholder-Key-01'), 'invalid', 'a missing work: invalid');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Placeholder-Key-01' || repeat('x', 60)), 'invalid',
  'an over-long key is never truncated into a match');
-- The PDF work: access and download are independent.
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b4', 'Placeholder-Pdf-02'), 'granted', 'the PDF key grants access');
select ok(exists (select 1 from public.work_served_media('c7000000-0000-0000-0000-0000000000b4') where slot = 'pdf' and download),
  'with access the PDF is served, downloadable only because downloads are on');
select is((select count(*)::integer from public.media where id = 'c7000000-0000-0000-0000-0000000000e2'), 1,
  'with access the PDF copy is readable');

-- ── Limits (D7): per account, successes included ────────────────────────────────────────
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a5');
select throws_ok($$ select public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Placeholder-Key-01') $$,
  'PT429', null, 'the sixth attempt in a minute is refused, a success among the five counted');
select tests.as_owner();
insert into private.rate_events (user_id, action, created_at)
select 'c7000000-0000-0000-0000-0000000000a6', 'work_key', now() - interval '10 minutes'
from generate_series(1, 20);
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a6');
select throws_ok($$ select public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Placeholder-Key-01') $$,
  'PT429', null, 'the 21st attempt in a day is refused');

-- ── Alert without lockout (D7) ──────────────────────────────────────────────────────────
select tests.as_owner();
insert into private.work_key_failures (work_id, user_id, created_at)
select 'c7000000-0000-0000-0000-0000000000b1',
       case when i % 2 = 0 then 'c7000000-0000-0000-0000-0000000000a6'::uuid
            else 'c7000000-0000-0000-0000-0000000000a4'::uuid end,
       now() - interval '5 minutes'
from generate_series(1, 49) i;
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a7');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Wrong-Key-0001'), 'invalid', 'failures past 50, from at least three accounts');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Wrong-Key-0002'), 'invalid', 'a further failure in the same hour');
select tests.as_owner();
select is((select count(*)::integer from public.audit_log
           where action = 'work.access_key_attack_suspected'
             and entity_id = 'c7000000-0000-0000-0000-0000000000b1'), 1,
  'more than 50 failures from three accounts give exactly one alert in the hour');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a7');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Placeholder-Key-01'), 'granted',
  'no lockout: a reader with the key still unlocks after the alert');

-- ── Pause (D7) ──────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a2');
select throws_ok($$ select public.set_work_unlock_paused('c7000000-0000-0000-0000-0000000000b1', true) $$,
  '42501', null, 'readers cannot pause unlocks');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.set_work_unlock_paused('c7000000-0000-0000-0000-0000000000b1', true) $$,
  'the administrator pauses new unlocks');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a8');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Placeholder-Key-01'), 'unavailable',
  'while paused, even the right key does not unlock');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a1');
select is((select count(*)::integer from public.works where id = 'c7000000-0000-0000-0000-0000000000b1'), 1,
  'existing grants keep working during a pause');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.set_work_unlock_paused('c7000000-0000-0000-0000-0000000000b1', false) $$, 'resumed');
select tests.as_owner();
select ok(exists (select 1 from public.audit_log where action = 'work.unlock_paused')
          and exists (select 1 from public.audit_log where action = 'work.unlock_resumed'),
  'the pause and resume are audited');

-- ── Revocation (D3) ─────────────────────────────────────────────────────────────────────
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.change_work_access_key('c7000000-0000-0000-0000-0000000000b1', 'Placeholder-Key-03') $$,
  'the administrator changes the key');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a1');
select is((select count(*)::integer from public.works where id = 'c7000000-0000-0000-0000-0000000000b1'), 0,
  'a key change ends earlier access at the next request');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Placeholder-Key-01'), 'invalid',
  'the old key no longer works');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Placeholder-Key-03'), 'granted',
  'the new key does');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.revoke_work_access_grant('c7000000-0000-0000-0000-0000000000b1', 'c7000000-0000-0000-0000-0000000000a1') $$,
  'the administrator revokes one reader');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a1');
select is(public.work_access_state('c7000000-0000-0000-0000-0000000000b1'), 'locked', 'that reader is locked out');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b1', 'Placeholder-Key-03'), 'granted',
  'a reader who still knows the current key can unlock again (documented)');

-- A grant made for an earlier version (a rotation committed during a redemption) is dead.
select tests.as_owner();
update private.work_access_grants set key_version = key_version - 1
where user_id = 'c7000000-0000-0000-0000-0000000000a1' and work_id = 'c7000000-0000-0000-0000-0000000000b1';
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a1');
select is(public.work_access_state('c7000000-0000-0000-0000-0000000000b1'), 'locked',
  'a grant for an earlier key version gives no access');
select tests.as_owner();
update private.work_access_grants set key_version = key_version + 1
where user_id = 'c7000000-0000-0000-0000-0000000000a1' and work_id = 'c7000000-0000-0000-0000-0000000000b1';

select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal2');
select ok((select has_key and active_grants >= 1 from public.admin_work_access('c7000000-0000-0000-0000-0000000000b1')),
  'the administrator sees the key state and grant count');
select ok(exists (select 1 from public.admin_work_access_grants('c7000000-0000-0000-0000-0000000000b1')
                  where user_id = 'c7000000-0000-0000-0000-0000000000a1' and current),
  'the administrator lists grants');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select * from public.admin_work_access('c7000000-0000-0000-0000-0000000000b1') $$,
  '42501', null, 'readers cannot read the administrator''s view');

-- ── Administrator compatibility (option R): existing functions on a protected work ──────
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal2');
select is((select count(*)::integer from public.works where id = 'c7000000-0000-0000-0000-0000000000b1'), 1,
  'the administrator reads the protected row');
select lives_ok($$ select public.unpublish_work('c7000000-0000-0000-0000-0000000000b1') $$,
  'unpublish_work works on a protected work');
-- A former reader keeps their grant row but learns nothing about an unlisted work.
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a1');
select ok((select slug is null and title is null and not current from public.my_work_grants()
           where work_id = 'c7000000-0000-0000-0000-0000000000b1'),
  'an unpublished work''s grant shows no address or title and is not current');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.publish_work('c7000000-0000-0000-0000-0000000000b1', (select version from public.work_drafts where work_id = 'c7000000-0000-0000-0000-0000000000b1')) $$,
  'publish_work works on a protected work');
-- A PDF work has no chapters: the function reads the protected row and refuses on its kind,
-- not on permissions.
select throws_ok($$ select public.create_section('c7000000-0000-0000-0000-0000000000b4', 'Placeholder C7 chapter', 'placeholder-c7-chapter') $$,
  '22023', 'Only stories, essays, manga and illustrated works have chapters.',
  'create_section reads the protected work row (refused on its kind only)');
select tests.as_owner();
select ok((select access_level = 'protected' and not (search_tsv @@ plainto_tsquery('english', 'text'))
           from public.works where id = 'c7000000-0000-0000-0000-0000000000b1'),
  'republishing keeps the level and the narrowed search vector');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.trash_work('c7000000-0000-0000-0000-0000000000b1') $$,
  'trash_work works on a protected work');
select lives_ok($$ select public.restore_work('c7000000-0000-0000-0000-0000000000b1') $$,
  'restore_work works on a protected work');

-- ── Level changes end grants; revoking the key ──────────────────────────────────────────
select lives_ok($$ select public.set_work_access_level('c7000000-0000-0000-0000-0000000000b4', 'public') $$,
  'back to public');
select tests.as_anon();
select is((select count(*)::integer from public.works where id = 'c7000000-0000-0000-0000-0000000000b4'), 1,
  'public again: visitors read it');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.set_work_access_level('c7000000-0000-0000-0000-0000000000b4', 'protected', 'Placeholder-Pdf-02', true) $$,
  'protected again, with the same key');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a5');
select is(public.work_access_state('c7000000-0000-0000-0000-0000000000b4'), 'locked',
  'D3: a level change ends earlier grants, even with the same key');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000aa', 'aal2');
select lives_ok($$ select public.revoke_work_access_key('c7000000-0000-0000-0000-0000000000b4') $$, 'key revoked');
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a4');
select is(public.redeem_work_key('c7000000-0000-0000-0000-0000000000b4', 'Placeholder-Pdf-02'), 'invalid',
  'after revocation nobody can unlock');
select tests.as_anon();
select ok(exists (select 1 from public.catalogue_works() where id = 'c7000000-0000-0000-0000-0000000000b4'),
  'a work with a revoked key stays listed');

-- ── No key anywhere in the audit log ────────────────────────────────────────────────────
select tests.as_owner();
select is_empty($$ select id from public.audit_log
                   where meta::text ~ '(Placeholder-Key-0|Placeholder-Pdf-0|Wrong-Key-)' $$,
  'no audit entry contains a key');

-- ── Account deletion removes grants and failures ────────────────────────────────────────
select tests.authenticate_as('c7000000-0000-0000-0000-0000000000a7', 'aal1', 60);
select lives_ok($$ select public.delete_own_account() $$, 'a reader deletes their account');
select tests.as_owner();
select is((select count(*)::integer from private.work_access_grants where user_id = 'c7000000-0000-0000-0000-0000000000a7')
        + (select count(*)::integer from private.work_key_failures where user_id = 'c7000000-0000-0000-0000-0000000000a7')
        + (select count(*)::integer from private.rate_events where user_id = 'c7000000-0000-0000-0000-0000000000a7'), 0,
  'deleting the account removes its grants, failures and attempts');

select * from finish();
rollback;
