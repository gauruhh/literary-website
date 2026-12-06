-- Phase 3 M3: autosave with optimistic concurrency, revision checkpoints, restoration and
-- local-recovery keys. Positive and negative cases for every new function and policy.
-- All text is labelled placeholder (CLAUDE.md rule 1).
begin;
select no_plan();

select tests.create_user('11111111-1111-1111-1111-111111111161', 'reader61@example.test');
select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa061', 'admin61@example.test');
select tests.make_admin('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa061');
select tests.create_work('00000000-0000-0000-0000-00000000f061', 'placeholder-autosave', 'draft');
select tests.create_work('00000000-0000-0000-0000-00000000f062', 'placeholder-other', 'draft');

-- A verse document whose whitespace must survive exactly.
create temporary table verse_doc as
select jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
  jsonb_build_object('type', 'verse', 'content', jsonb_build_array(
    jsonb_build_object('type', 'text',
      'text', E'नमुना पङ्क्ति १ ।\n    नमुना पङ्क्ति २ (placeholder) ॥\n\n\tनमुना पङ्क्ति ३  ')))))
  as doc;
grant select on verse_doc to authenticated, anon;

-- ── Who may call ────────────────────────────────────────────────────────────────────────
select ok(
  not has_function_privilege('anon', 'public.save_work_draft(uuid, integer, text, jsonb, text)', 'execute')
  and not has_function_privilege('anon', 'public.restore_work_revision(uuid, uuid, integer)', 'execute'),
  'anon cannot execute the save or restore functions'
);

select tests.authenticate_as('11111111-1111-1111-1111-111111111161', 'aal2');
select throws_ok(
  $$ select * from public.save_work_draft('00000000-0000-0000-0000-00000000f061', 1, 'x', tests.doc(), 'autosave') $$,
  '42501', null, 'a reader cannot save a draft');
select throws_ok(
  $$ select * from public.restore_work_revision('00000000-0000-0000-0000-00000000f061', gen_random_uuid(), 1) $$,
  '42501', null, 'a reader cannot restore a revision');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa061', 'aal1');
select throws_ok(
  $$ select * from public.save_work_draft('00000000-0000-0000-0000-00000000f061', 1, 'x', tests.doc(), 'autosave') $$,
  '42501', null, 'ST-04: an aal1 admin cannot save a draft');

-- ── Saving ──────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa061', 'aal2');

select results_eq(
  $$ select outcome, new_version from public.save_work_draft('00000000-0000-0000-0000-00000000f061', 1,
       'नमुना शीर्षक (placeholder)', (select doc from verse_doc), 'autosave') $$,
  $$ values ('saved'::text, 2) $$,
  'an aal2 admin saves with the current version; the version goes up');
select is(
  (select doc from public.work_drafts where work_id = '00000000-0000-0000-0000-00000000f061'),
  (select doc from verse_doc),
  'verse is stored exactly: indentation, tab, blank line, trailing spaces, danda');
select results_eq(
  $$ select reason, count(*)::int from public.work_revisions
     where work_id = '00000000-0000-0000-0000-00000000f061' group by reason $$,
  $$ values ('autosave'::text, 1) $$,
  'the first autosave records a checkpoint');

select results_eq(
  $$ select outcome, new_version from public.save_work_draft('00000000-0000-0000-0000-00000000f061', 2,
       'नमुना शीर्षक (placeholder)', tests.doc('Placeholder edit one.'), 'autosave') $$,
  $$ values ('saved'::text, 3) $$,
  'a second autosave succeeds');
select is(
  (select count(*)::int from public.work_revisions where work_id = '00000000-0000-0000-0000-00000000f061'),
  1, 'autosave checkpoints are at most one per 10 minutes');

-- Conflict: a stale version writes nothing.
select results_eq(
  $$ select outcome, new_version from public.save_work_draft('00000000-0000-0000-0000-00000000f061', 2,
       'Stale placeholder', tests.doc('Stale placeholder text.'), 'autosave') $$,
  $$ values ('conflict'::text, 3) $$,
  'a save from an older version is refused as a conflict and reports the stored version');
select is(
  (select doc from public.work_drafts where work_id = '00000000-0000-0000-0000-00000000f061'),
  tests.doc('Placeholder edit one.'),
  'a conflicting save leaves the stored draft unchanged');
select is(
  (select count(*)::int from public.work_revisions where work_id = '00000000-0000-0000-0000-00000000f061'),
  1, 'a conflicting save records no revision');

-- Manual save: always a revision; an unchanged manual save does not duplicate it.
select results_eq(
  $$ select outcome, new_version from public.save_work_draft('00000000-0000-0000-0000-00000000f061', 3,
       'नमुना शीर्षक (placeholder)', tests.doc('Placeholder edit two.'), 'manual') $$,
  $$ values ('saved'::text, 4) $$,
  'a manual save succeeds');
select results_eq(
  $$ select outcome, new_version from public.save_work_draft('00000000-0000-0000-0000-00000000f061', 4,
       'नमुना शीर्षक (placeholder)', tests.doc('Placeholder edit two.'), 'manual') $$,
  $$ values ('saved'::text, 4) $$,
  'saving unchanged text keeps the version');
select is(
  (select count(*)::int from public.work_revisions
   where work_id = '00000000-0000-0000-0000-00000000f061' and reason = 'manual'),
  1, 'a manual save records one revision, and saving the same text again adds none');

-- Overwrite after a conflict keeps the replaced text.
select results_eq(
  $$ select outcome, new_version from public.save_work_draft('00000000-0000-0000-0000-00000000f061', 4,
       'नमुना शीर्षक (placeholder)', tests.doc('Placeholder from the other window.'), 'overwrite') $$,
  $$ values ('saved'::text, 5) $$,
  'overwriting with the current version succeeds');
select is(
  (select doc from public.work_revisions
   where work_id = '00000000-0000-0000-0000-00000000f061' and reason = 'replaced'),
  tests.doc('Placeholder edit two.'),
  'overwriting keeps the replaced text as a revision');

select throws_ok(
  $$ select * from public.save_work_draft('00000000-0000-0000-0000-00000000f061', 5, 'x', tests.doc(), 'publish') $$,
  '22023', null, 'an unknown save mode is refused');
select throws_ok(
  $$ select * from public.save_work_draft('00000000-0000-0000-0000-00000000f061', 5, 'e' || U&'\0301', tests.doc(), 'manual') $$,
  '23514', null, 'a title that is not NFC is refused by the table check');
select throws_ok(
  $$ select * from public.save_work_draft('00000000-0000-0000-0000-00000000f061', 5, 'x', '{"type":"paragraph"}', 'manual') $$,
  '23514', null, 'a document that is not a doc is refused by the table check');
select throws_ok(
  $$ select * from public.save_work_draft(gen_random_uuid(), 1, 'x', tests.doc(), 'manual') $$,
  'P0002', null, 'saving a draft that does not exist fails');

-- ── Restoring ───────────────────────────────────────────────────────────────────────────
create temporary table first_checkpoint as
select id from public.work_revisions
where work_id = '00000000-0000-0000-0000-00000000f061' and reason = 'autosave';
grant select on first_checkpoint to authenticated;

select results_eq(
  $$ select outcome, new_version from public.restore_work_revision('00000000-0000-0000-0000-00000000f061',
       (select id from first_checkpoint), 4) $$,
  $$ values ('conflict'::text, 5) $$,
  'restoring from an older version is refused as a conflict');
select is(
  (select doc from public.work_drafts where work_id = '00000000-0000-0000-0000-00000000f061'),
  tests.doc('Placeholder from the other window.'),
  'a conflicting restore changes nothing');

select results_eq(
  $$ select outcome, new_version from public.restore_work_revision('00000000-0000-0000-0000-00000000f061',
       (select id from first_checkpoint), 5) $$,
  $$ values ('restored'::text, 6) $$,
  'restoring a revision succeeds with the current version');
select is(
  (select doc from public.work_drafts where work_id = '00000000-0000-0000-0000-00000000f061'),
  (select doc from verse_doc),
  'the restored draft is the revision''s text, verse whitespace intact');
select is(
  (select doc from public.work_revisions
   where work_id = '00000000-0000-0000-0000-00000000f061' and reason = 'before_restore'),
  tests.doc('Placeholder from the other window.'),
  'restoring first keeps the replaced draft as a revision, so nothing is destroyed');

select throws_ok(
  $$ select * from public.restore_work_revision('00000000-0000-0000-0000-00000000f062',
       (select id from first_checkpoint), 1) $$,
  'P0002', null, 'a revision of another work cannot be restored into this one');

-- Unsaved copies are kept through keep_unsaved_copy, with a fixed reason (M6, OI-33).
select lives_ok(
  $$ select public.keep_unsaved_copy('00000000-0000-0000-0000-00000000f061', null, 'Placeholder copy',
       tests.doc('Placeholder unsaved.')) $$,
  'an aal2 admin can keep an unsaved copy as a revision');
select is(
  (select reason from public.work_revisions where title = 'Placeholder copy'), 'unsaved_copy',
  'the copy is recorded as an unsaved copy');
select throws_ok(
  $$ insert into public.work_revisions (work_id, title, doc, reason)
     values ('00000000-0000-0000-0000-00000000f061', 'Placeholder copy', tests.doc(), 'publish') $$,
  '42501', null, 'not even the aal2 admin can write a revision directly (no forged reason)');
select tests.as_owner();
select throws_ok(
  $$ insert into public.work_revisions (work_id, title, doc, reason)
     values ('00000000-0000-0000-0000-00000000f061', 'x', tests.doc(), 'other') $$,
  '23514', null, 'unknown revision reasons are refused');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa061', 'aal2');

-- ── Recovery keys ───────────────────────────────────────────────────────────────────────
select lives_ok(
  $$ insert into public.editor_recovery_keys (user_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa061') $$,
  'an aal2 admin can create their own recovery key');
select is(
  (select octet_length(key) from public.editor_recovery_keys),
  32, 'the database generates a 256-bit key');
select throws_ok(
  $$ insert into public.editor_recovery_keys (user_id, key) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa061', '\x00') $$,
  '42501', null, 'nobody can choose the key');
select throws_ok(
  $$ insert into public.editor_recovery_keys (user_id) values ('11111111-1111-1111-1111-111111111161') $$,
  '42501', null, 'an admin cannot create a key for another account');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa061', 'aal1');
select is_empty($$ select key from public.editor_recovery_keys $$,
  'ST-04: an aal1 session of the admin cannot read the key');

select tests.authenticate_as('11111111-1111-1111-1111-111111111161', 'aal2');
select is_empty($$ select key from public.editor_recovery_keys $$,
  'another account cannot read the admin''s key');
select throws_ok(
  $$ insert into public.editor_recovery_keys (user_id) values ('11111111-1111-1111-1111-111111111161') $$,
  '42501', null, 'a reader cannot create a recovery key');
select throws_ok(
  $$ insert into public.work_revisions (work_id, title, doc, reason)
     values ('00000000-0000-0000-0000-00000000f061', 'x', tests.doc(), 'unsaved_copy') $$,
  '42501', null, 'a reader cannot write revisions');
delete from public.editor_recovery_keys;
select tests.as_owner();
select is(
  (select count(*)::int from public.editor_recovery_keys), 1,
  'a reader''s delete removes nothing');

select tests.as_anon();
select throws_ok($$ select key from public.editor_recovery_keys $$, '42501', null,
  'anon has no access to recovery keys');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa061', 'aal2');
delete from public.editor_recovery_keys;
select tests.as_owner();
select is(
  (select count(*)::int from public.editor_recovery_keys), 0,
  'the admin can delete their own key (done on sign-out)');

select * from finish();
rollback;
