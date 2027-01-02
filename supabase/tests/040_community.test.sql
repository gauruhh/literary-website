-- Comments (post-moderation, ADR-018 revised 2026-12-10), reactions, reports, counters,
-- rate limits.
-- ST-05 · ST-05b · ST-06 · ST-13
begin;
select no_plan();

select tests.create_user('11111111-1111-1111-1111-111111111111', 'reader1@example.test', 'Placeholder Reader One');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'reader2@example.test', 'Placeholder Reader Two');
select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin@example.test');
select tests.make_admin('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

select tests.create_work('00000000-0000-0000-0000-00000000a001', 'placeholder-open');
select tests.create_work('00000000-0000-0000-0000-00000000a002', 'placeholder-draft', 'draft');
select tests.create_work('00000000-0000-0000-0000-00000000a003', 'placeholder-closed', 'published', now(), false, false);
select tests.create_work('00000000-0000-0000-0000-00000000a004', 'placeholder-other');
insert into public.work_sections (id, work_id, position, slug, status, title, published_doc, published_at)
values ('00000000-0000-0000-0000-00000000b004', '00000000-0000-0000-0000-00000000a004', 1, 'one',
        'published', 'Placeholder Chapter', tests.doc(), now());

-- A comment held under the earlier pre-moderation policy (stays private, never auto-published).
insert into public.comments (id, work_id, user_id, body, status)
values ('00000000-0000-0000-0000-0000000c0009', '00000000-0000-0000-0000-00000000a001',
        '11111111-1111-1111-1111-111111111111', 'Placeholder held comment.', 'pending');

-- ── Comments: reader one writes (post-moderation, ADR-018 revised 2026-12-10) ───────────
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select results_eq(
  $$ insert into public.comments (id, work_id, body)
     values ('00000000-0000-0000-0000-0000000c0001', '00000000-0000-0000-0000-00000000a001', 'Placeholder comment.')
     returning status::text, user_id $$,
  $$ values ('approved'::text, '11111111-1111-1111-1111-111111111111'::uuid) $$,
  'a new comment is public at once and attributed to its author (post-moderation)');
select throws_ok(
  $$ insert into public.comments (work_id, body, status)
     values ('00000000-0000-0000-0000-00000000a001', 'Placeholder.', 'hidden') $$,
  '42501', null, 'ST-05: a reader cannot choose a comment''s status');
select throws_ok(
  $$ insert into public.comments (work_id, body, user_id)
     values ('00000000-0000-0000-0000-00000000a001', 'Placeholder.', '22222222-2222-2222-2222-222222222222') $$,
  '42501', null, 'a reader cannot comment as someone else');
select throws_ok(
  $$ update public.comments set status = 'hidden' where id = '00000000-0000-0000-0000-0000000c0001' $$,
  '42501', null, 'ST-05: a reader cannot change their comment''s status');
select results_eq(
  $$ update public.comments set body = 'Placeholder comment, edited.'
     where id = '00000000-0000-0000-0000-0000000c0001' returning body, edited_at is not null, status::text $$,
  $$ values ('Placeholder comment, edited.'::text, true, 'approved'::text) $$,
  'a reader edits their own public comment; it is marked as edited and stays public');
select is_empty(
  $$ update public.comments set body = 'Placeholder held comment, edited.'
     where id = '00000000-0000-0000-0000-0000000c0009' returning id $$,
  'a comment held under the earlier policy cannot be edited (or published) by its author');
select throws_ok(
  $$ insert into public.comments (work_id, body) values ('00000000-0000-0000-0000-00000000a002', 'Placeholder.') $$,
  '42501', null, 'no comments on unpublished works');
select throws_ok(
  $$ insert into public.comments (work_id, body) values ('00000000-0000-0000-0000-00000000a003', 'Placeholder.') $$,
  '42501', null, 'no comments where the author has turned comments off');
select throws_ok(
  $$ insert into public.comments (work_id, body) values ('00000000-0000-0000-0000-00000000a001', '   ') $$,
  '23514', null, 'blank comments are rejected');
select throws_ok(
  $$ insert into public.comments (work_id, body) values ('00000000-0000-0000-0000-00000000a001', repeat('x', 4001)) $$,
  '23514', null, 'comments are at most 4000 characters');
select throws_ok(
  $$ insert into public.comments (work_id, section_id, body)
     values ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000b004', 'Placeholder.') $$,
  '23514', null, 'a comment cannot point at another work''s chapter');
select throws_ok(
  $$ insert into public.comments (work_id, parent_id, body)
     values ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-0000000c0009', 'Placeholder reply.') $$,
  '23514', null, 'replies to a comment that is not public are rejected');

-- ── Others see only public comments (ST-05b) ────────────────────────────────────────────
select tests.as_anon();
select results_eq($$ select id from public.comments $$,
  array['00000000-0000-0000-0000-0000000c0001'::uuid],
  'ST-05b: anon sees the public comment and not the held one');
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');
select results_eq($$ select id from public.comments $$,
  array['00000000-0000-0000-0000-0000000c0001'::uuid],
  'ST-05b: another reader sees only the public comment');
select is_empty(
  $$ update public.comments set body = 'Hijacked' where id = '00000000-0000-0000-0000-0000000c0001' returning id $$,
  'ST-06: a reader cannot edit another reader''s comment');
select is_empty(
  $$ delete from public.comments where id = '00000000-0000-0000-0000-0000000c0001' returning id $$,
  'ST-06: a reader cannot delete another reader''s comment');
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select results_eq($$ select status::text as status from public.comments order by 1 $$,
  array['approved', 'pending'],
  'ST-05b: the author sees their own comments with their status');

-- ── Moderation: hide, restore (audited) ─────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal1');
select is_empty(
  $$ update public.comments set status = 'hidden' where id = '00000000-0000-0000-0000-0000000c0001' returning id $$,
  'an aal1 admin cannot moderate');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal2');
select results_eq(
  $$ update public.comments set status = 'hidden' where id = '00000000-0000-0000-0000-0000000c0001'
     returning status::text $$,
  array['hidden'], 'the aal2 admin hides a comment');
select tests.as_owner();
select results_eq(
  $$ select moderated_by from public.comments where id = '00000000-0000-0000-0000-0000000c0001' $$,
  array['aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid], 'the moderator is recorded on the comment');
select tests.as_anon();
select is_empty($$ select id from public.comments $$, 'a hidden comment is no longer public');
select results_eq($$ select comments from public.work_engagement $$, array[0],
  'hiding a comment removes it from the public count');

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select is_empty(
  $$ update public.comments set body = 'Placeholder, edited to come back.'
     where id = '00000000-0000-0000-0000-0000000c0001' returning id $$,
  'ST-05: editing cannot make a hidden comment public again');
select is_empty(
  $$ update public.comments set status = 'approved' where id = '00000000-0000-0000-0000-0000000c0001' returning id $$,
  'ST-05: the author cannot restore a hidden comment');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal2');
select results_eq(
  $$ update public.comments set status = 'approved' where id = '00000000-0000-0000-0000-0000000c0001'
     returning status::text $$,
  array['approved'], 'the administrator restores a hidden comment');
select results_eq(
  $$ select count(*) from public.audit_log where action = 'comment.moderated'
     and entity_id = '00000000-0000-0000-0000-0000000c0001' $$,
  array[2::bigint], 'hiding and restoring are both written to the audit log');

select tests.as_anon();
select results_eq($$ select body from public.comments $$, array['Placeholder comment, edited.'],
  'anon sees the restored comment');
select results_eq(
  $$ select display_name from public.profiles $$, array['Placeholder Reader One'],
  'anon sees the display name of a reader with a public comment, and nobody else');
select results_eq($$ select comments from public.work_engagement $$, array[1],
  'the public comment count includes public comments only');

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select moderated_by from public.comments $$, '42501', null,
  'readers cannot see which account moderated a comment (security review 2026-12-02)');
select lives_ok($$ select id, status, moderated_at from public.comments $$,
  'readers can still read the public comment columns');

-- ── Replies and rate limits (ST-13) ─────────────────────────────────────────────────────
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');
select lives_ok(
  $$ insert into public.comments (id, work_id, parent_id, body)
     values ('00000000-0000-0000-0000-0000000c0002', '00000000-0000-0000-0000-00000000a001',
             '00000000-0000-0000-0000-0000000c0001', 'Placeholder reply.') $$,
  'a reader replies to a public comment');
select throws_ok(
  $$ insert into public.comments (work_id, parent_id, body)
     values ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-0000000c0002', 'Placeholder.') $$,
  '23514', null, 'replies are one level deep');
select throws_ok(
  $$ insert into public.comments (work_id, body) values ('00000000-0000-0000-0000-00000000a001', 'Placeholder reply.') $$,
  '23514', null, 'SR-08: the same text twice in a day is refused');
select throws_ok(
  $$ insert into public.comments (work_id, body)
     values ('00000000-0000-0000-0000-00000000a001', 'See http://a.example https://b.example www.c.example') $$,
  '23514', null, 'SR-08: at most two links in a comment');

select lives_ok($$
  do $do$
  begin
    for i in 1..4 loop
      insert into public.comments (work_id, body)
      values ('00000000-0000-0000-0000-00000000a001', 'Placeholder burst ' || i);
    end loop;
  end
  $do$
$$, 'five comments in a minute are allowed');
select throws_ok(
  $$ insert into public.comments (work_id, body) values ('00000000-0000-0000-0000-00000000a001', 'Placeholder 6th') $$,
  'PT429', null, 'ST-13: the sixth comment in a minute is rejected');
select lives_ok(
  $$ delete from public.comments where body like 'Placeholder burst %' $$,
  'a reader deletes their own comments');
select throws_ok(
  $$ insert into public.comments (work_id, body) values ('00000000-0000-0000-0000-00000000a001', 'Placeholder again') $$,
  'PT429', null, 'OI-21: deleting comments does not reset the limit');

-- ── Reports ─────────────────────────────────────────────────────────────────────────────
select lives_ok(
  $$ insert into public.comment_reports (comment_id, reason)
     values ('00000000-0000-0000-0000-0000000c0001', 'Placeholder reason') $$,
  'a reader reports a public comment');
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select is_empty($$ select comment_id from public.comment_reports $$,
  'readers cannot see other readers'' reports');

-- Deleting a parent keeps other readers' replies.
select results_eq(
  $$ delete from public.comments where id = '00000000-0000-0000-0000-0000000c0001' returning id $$,
  array['00000000-0000-0000-0000-0000000c0001'::uuid], 'a reader deletes their own comment');
select tests.as_owner();
select results_eq(
  $$ select parent_id is null from public.comments where id = '00000000-0000-0000-0000-0000000c0002' $$,
  array[true], 'replies survive the deletion of their parent');

-- ── Reactions ───────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select lives_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-00000000a001', 'loved') $$,
  'a reader reacts to a published work');
select lives_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-00000000a001', 'thought_provoking') $$,
  'a reader may choose another reaction');
select results_eq(
  $$ select kind::text from public.reactions where work_id = '00000000-0000-0000-0000-00000000a001' $$,
  array['thought_provoking'], 'the new reaction replaces the earlier one (migration 19)');
select throws_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-00000000a001', 'thought_provoking') $$,
  '23505', null, 'the same reaction only once');
select lives_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-00000000a001', 'loved') $$,
  'and back to the first one');
select throws_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-00000000a002', 'loved') $$,
  '42501', null, 'no reactions on unpublished works');
select throws_ok(
  $$ insert into public.reactions (work_id, kind, user_id)
     values ('00000000-0000-0000-0000-00000000a004', 'loved', '22222222-2222-2222-2222-222222222222') $$,
  '42501', null, 'a reader cannot react on someone else''s behalf');

select tests.as_anon();
select results_eq(
  $$ select loved, thought_provoking from public.work_engagement
     where work_id = '00000000-0000-0000-0000-00000000a001' $$,
  $$ values (1, 0) $$, 'anon sees reaction totals: one per reader');
select throws_ok($$ select user_id from public.reactions $$, '42501', null,
  'anon cannot see who reacted');

select tests.authenticate_as('22222222-2222-2222-2222-222222222222');
select is_empty($$ select user_id from public.reactions $$,
  'a reader cannot see other readers'' reactions');
select is_empty(
  $$ delete from public.reactions where user_id = '11111111-1111-1111-1111-111111111111' returning kind $$,
  'a reader cannot remove another reader''s reaction');

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select results_eq(
  $$ delete from public.reactions where work_id = '00000000-0000-0000-0000-00000000a001'
     and kind = 'loved' returning kind::text $$,
  array['loved'], 'a reader removes their own reaction');
select tests.as_anon();
select results_eq(
  $$ select loved from public.work_engagement where work_id = '00000000-0000-0000-0000-00000000a001' $$,
  array[0], 'removing a reaction decrements the total');

-- Engagement of hidden works stays hidden.
select tests.as_owner();
insert into public.work_engagement (work_id, loved) values ('00000000-0000-0000-0000-00000000a002', 3);
select tests.as_anon();
select is_empty(
  $$ select work_id from public.work_engagement where work_id = '00000000-0000-0000-0000-00000000a002' $$,
  'totals of unpublished works are not public');

select * from finish();
rollback;
