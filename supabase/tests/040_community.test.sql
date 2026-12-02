-- Comments (all held for moderation), reactions, reports, counters, rate limits.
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

-- ── Comments: reader one writes ─────────────────────────────────────────────────────────
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select results_eq(
  $$ insert into public.comments (id, work_id, body)
     values ('00000000-0000-0000-0000-0000000c0001', '00000000-0000-0000-0000-00000000a001', 'Placeholder comment.')
     returning status::text, user_id $$,
  $$ values ('pending'::text, '11111111-1111-1111-1111-111111111111'::uuid) $$,
  'a new comment is stored as pending and attributed to its author (ADR-018)');
select throws_ok(
  $$ insert into public.comments (work_id, body, status)
     values ('00000000-0000-0000-0000-00000000a001', 'Placeholder.', 'approved') $$,
  '42501', null, 'ST-05: a reader cannot submit an approved comment');
select throws_ok(
  $$ insert into public.comments (work_id, body, user_id)
     values ('00000000-0000-0000-0000-00000000a001', 'Placeholder.', '22222222-2222-2222-2222-222222222222') $$,
  '42501', null, 'a reader cannot comment as someone else');
select throws_ok(
  $$ update public.comments set status = 'approved' where id = '00000000-0000-0000-0000-0000000c0001' $$,
  '42501', null, 'ST-05: a reader cannot approve their own comment');
select results_eq(
  $$ update public.comments set body = 'Placeholder comment, edited.'
     where id = '00000000-0000-0000-0000-0000000c0001' returning body, edited_at is not null $$,
  $$ values ('Placeholder comment, edited.'::text, true) $$,
  'a reader edits their own pending comment');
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
     values ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-0000000c0001', 'Placeholder reply.') $$,
  '23514', null, 'replies to a pending comment are rejected');

-- ── Others cannot see pending comments (ST-05b) ─────────────────────────────────────────
select tests.as_anon();
select is_empty($$ select id from public.comments $$, 'ST-05b: anon does not see pending comments');
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');
select is_empty($$ select id from public.comments $$, 'ST-05b: another reader does not see pending comments');
select is_empty(
  $$ update public.comments set body = 'Hijacked' where id = '00000000-0000-0000-0000-0000000c0001' returning id $$,
  'ST-06: a reader cannot edit another reader''s comment');
select is_empty(
  $$ delete from public.comments where id = '00000000-0000-0000-0000-0000000c0001' returning id $$,
  'ST-06: a reader cannot delete another reader''s comment');
select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select results_eq($$ select status::text from public.comments $$, array['pending'],
  'ST-05b: the author sees their own comment as pending');

-- ── Moderation ──────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal1');
select is_empty(
  $$ update public.comments set status = 'approved' where id = '00000000-0000-0000-0000-0000000c0001' returning id $$,
  'an aal1 admin cannot moderate');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal2');
select results_eq(
  $$ update public.comments set status = 'approved' where id = '00000000-0000-0000-0000-0000000c0001'
     returning status::text $$,
  array['approved'], 'the aal2 admin approves a comment');
select tests.as_owner();
select results_eq(
  $$ select moderated_by from public.comments where id = '00000000-0000-0000-0000-0000000c0001' $$,
  array['aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid], 'the moderator is recorded on the comment');
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal2');
select results_eq(
  $$ select count(*) from public.audit_log where action = 'comment.moderated'
     and entity_id = '00000000-0000-0000-0000-0000000c0001' $$,
  array[1::bigint], 'moderation is written to the audit log');

select tests.as_anon();
select results_eq($$ select body from public.comments $$, array['Placeholder comment, edited.'],
  'anon sees the approved comment');
select results_eq(
  $$ select display_name from public.profiles $$, array['Placeholder Reader One'],
  'anon sees the display name of a reader with an approved comment, and nobody else');
select results_eq($$ select comments from public.work_engagement $$, array[1],
  'the public comment count includes approved comments only');

select tests.authenticate_as('11111111-1111-1111-1111-111111111111');
select is_empty(
  $$ update public.comments set body = 'Changed after approval'
     where id = '00000000-0000-0000-0000-0000000c0001' returning id $$,
  'approved comments cannot be edited by their author');
select throws_ok($$ select moderated_by from public.comments $$, '42501', null,
  'readers cannot see which account moderated a comment (security review 2026-12-02)');
select lives_ok($$ select id, status, moderated_at from public.comments $$,
  'readers can still read the public comment columns');

-- ── Replies and rate limit (ST-13) ──────────────────────────────────────────────────────
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');
select lives_ok(
  $$ insert into public.comments (id, work_id, parent_id, body)
     values ('00000000-0000-0000-0000-0000000c0002', '00000000-0000-0000-0000-00000000a001',
             '00000000-0000-0000-0000-0000000c0001', 'Placeholder reply.') $$,
  'a reader replies to an approved comment');
select tests.as_owner();
update public.comments set status = 'approved' where id = '00000000-0000-0000-0000-0000000c0002';
select tests.authenticate_as('22222222-2222-2222-2222-222222222222');
select throws_ok(
  $$ insert into public.comments (work_id, parent_id, body)
     values ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-0000000c0002', 'Placeholder.') $$,
  '23514', null, 'replies are one level deep');

select lives_ok($$
  do $do$
  begin
    for i in 1..9 loop
      insert into public.comments (work_id, body)
      values ('00000000-0000-0000-0000-00000000a001', 'Placeholder burst ' || i);
    end loop;
  end
  $do$
$$, 'ten comments in a minute are allowed');
select throws_ok(
  $$ insert into public.comments (work_id, body) values ('00000000-0000-0000-0000-00000000a001', 'Placeholder 11th') $$,
  'PT429', null, 'ST-13: the eleventh comment in a minute is rejected');

-- ── Reports ─────────────────────────────────────────────────────────────────────────────
select lives_ok(
  $$ insert into public.comment_reports (comment_id, reason)
     values ('00000000-0000-0000-0000-0000000c0001', 'Placeholder reason') $$,
  'a reader reports an approved comment');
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
  'a reader can give several different reactions');
select throws_ok(
  $$ insert into public.reactions (work_id, kind) values ('00000000-0000-0000-0000-00000000a001', 'loved') $$,
  '23505', null, 'each reaction kind only once per reader');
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
  $$ values (1, 1) $$, 'anon sees reaction totals');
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
